/* Censor by Mimi source guide: Persistent DNS-over-TLS gateway; validates device requests, obtains central policy decisions, and forwards permitted queries to the configured encrypted upstream. */
"""Small DNS-over-TLS gateway. Policy decisions are delegated to Supabase Edge Functions."""
from __future__ import annotations

import asyncio
import hmac
import json
import logging
import os
import ssl
import struct
import urllib.error
import urllib.request
from urllib.parse import urlparse
from typing import NamedTuple

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("censor-dns")


class Question(NamedTuple):
    name: str
    qtype: int
    qclass: int
    end: int


/** Canonicalizes DNS names before classification and decision requests. */
def normalize_domain(value: str) -> str:
    domain = value.rstrip(".").encode("idna").decode("ascii").lower()
    labels = domain.split(".")
    if len(domain) > 253 or len(labels) < 2 or any(
        not label or len(label) > 63 or not label[0].isalnum() or not label[-1].isalnum()
        or any(not (char.isalnum() or char == "-") for char in label)
        for label in labels
    ):
        raise ValueError("invalid domain")
    return domain


/** Extracts the queried name and record type from a DNS wire-format packet. */
def parse_question(packet: bytes) -> Question:
    if len(packet) < 17:
        raise ValueError("short DNS packet")
    _, _, qdcount, _, _, _ = struct.unpack_from("!HHHHHH", packet, 0)
    if qdcount != 1:
        raise ValueError("exactly one DNS question is supported")
    labels, offset = read_name(packet, 12)
    if offset + 4 > len(packet):
        raise ValueError("truncated DNS question type")
    qtype, qclass = struct.unpack_from("!HH", packet, offset)
    return Question(normalize_domain(".".join(labels)), qtype, qclass, offset + 4)


/** Collects canonical CNAME targets so aliases can be checked against filtering decisions. */
def cname_targets(packet: bytes) -> list[str]:
    """Return validated IN-class CNAME targets in a DNS response's answer section."""
    if len(packet) < 12:
        raise ValueError("short DNS response")
    flags, questions, answers, authorities, additionals = struct.unpack_from("!HHHHH", packet, 2)
    if not flags & 0x8000:
        raise ValueError("upstream packet is not a DNS response")
    offset = 12
    for _ in range(questions):
        _, offset = read_name(packet, offset)
        if offset + 4 > len(packet):
            raise ValueError("truncated DNS response question")
        offset += 4
    targets: list[str] = []
    for section_index, section_count in enumerate((answers, authorities, additionals)):
        for _ in range(section_count):
            _, offset = read_name(packet, offset)
            if offset + 10 > len(packet):
                raise ValueError("truncated DNS response record")
            record_type, record_class = struct.unpack_from("!HH", packet, offset)
            data_length = struct.unpack_from("!H", packet, offset + 8)[0]
            data_start = offset + 10
            data_end = data_start + data_length
            if data_end > len(packet):
                raise ValueError("truncated DNS response data")
            if section_index == 0 and record_type == 5 and record_class == 1:
                labels, consumed = read_name(packet, data_start)
                if consumed != data_end:
                    raise ValueError("invalid CNAME target encoding")
                targets.append(normalize_domain(".".join(labels)))
            offset = data_end
    return targets


def validate_response(query: bytes, response: bytes) -> None:
    """Reject upstream answers that do not correspond to the submitted DNS question."""
    if len(query) < 12 or len(response) < 12:
        raise ValueError("short DNS query or response")
    query_id = struct.unpack_from("!H", query, 0)[0]
    response_id = struct.unpack_from("!H", response, 0)[0]
    query_flags = struct.unpack_from("!H", query, 2)[0]
    response_flags = struct.unpack_from("!H", response, 2)[0]
    if query_flags & 0x8000 or query_id != response_id or not response_flags & 0x8000:
        raise ValueError("upstream response ID or response flag is invalid")
    expected = parse_question(query)
    received = parse_question(response)
    if (expected.name, expected.qtype, expected.qclass) != (received.name, received.qtype, received.qclass):
        raise ValueError("upstream response question does not match the request")


def read_name(packet: bytes, start: int) -> tuple[list[str], int]:
    labels: list[str] = []
    offset = start
    return_offset = -1
    visited: set[int] = set()
    while True:
        if offset >= len(packet) or offset in visited or len(visited) > 128:
            raise ValueError("invalid DNS name")
        visited.add(offset)
        size = packet[offset]
        if size == 0:
            offset += 1
            return labels, return_offset if return_offset >= 0 else offset
        if size & 0xC0 == 0xC0:
            if offset + 1 >= len(packet):
                raise ValueError("truncated DNS pointer")
            pointer = ((size & 0x3F) << 8) | packet[offset + 1]
            if pointer >= len(packet):
                raise ValueError("invalid DNS pointer")
            if return_offset < 0:
                return_offset = offset + 2
            offset = pointer
            continue
        if size & 0xC0 or size > 63 or offset + 1 + size > len(packet):
            raise ValueError("invalid DNS label")
        labels.append(packet[offset + 1 : offset + 1 + size].decode("ascii"))
        offset += size + 1


def _additional_records(packet: bytes) -> list[tuple[int, int, int, int, int]]:
    _, _, qd, an, ns, ar = struct.unpack_from("!HHHHHH", packet)
    offset = 12
    for _ in range(qd):
        _, offset = read_name(packet, offset)
        offset += 4
    for _ in range(an + ns):
        _, offset = read_name(packet, offset)
        if offset + 10 > len(packet):
            raise ValueError("truncated resource record")
        data_length = struct.unpack_from("!H", packet, offset + 8)[0]
        offset += 10 + data_length
    records = []
    for _ in range(ar):
        start = offset
        _, offset = read_name(packet, offset)
        if offset + 10 > len(packet):
            raise ValueError("truncated additional record")
        record_type = struct.unpack_from("!H", packet, offset)[0]
        data_length = struct.unpack_from("!H", packet, offset + 8)[0]
        data_start = offset + 10
        end = data_start + data_length
        if end > len(packet):
            raise ValueError("truncated additional data")
        records.append((start, offset, data_start, end, record_type))
        offset = end
    return records


DEVICE_TOKEN_OPTION = 65001


def _read_edns_token(packet: bytes) -> str | None:
    for _, _, data_start, end, record_type in _additional_records(packet):
        if record_type != 41:
            continue
        offset = data_start
        while offset + 4 <= end:
            code, length = struct.unpack_from("!HH", packet, offset)
            value = packet[offset + 4 : offset + 4 + length]
            if offset + 4 + length > end:
                raise ValueError("invalid EDNS option")
            if code == DEVICE_TOKEN_OPTION:
                token = value.decode("ascii")
                if len(token) == 64 and all(char in "0123456789abcdef" for char in token.lower()):
                    return token
                raise ValueError("invalid device credential option")
            offset += 4 + length
    return None


def strip_device_token(packet: bytes) -> bytes:
    for start, type_offset, data_start, end, record_type in _additional_records(packet):
        if record_type != 41:
            continue
        options = bytearray()
        offset = data_start
        while offset + 4 <= end:
            code, length = struct.unpack_from("!HH", packet, offset)
            option_end = offset + 4 + length
            if option_end > end:
                raise ValueError("invalid EDNS option")
            if code != DEVICE_TOKEN_OPTION:
                options.extend(packet[offset:option_end])
            offset = option_end
        if len(options) == end - data_start:
            return packet
        if not options:
            result = bytearray(packet[:start] + packet[end:])
            arcount = struct.unpack_from("!H", result, 10)[0]
            struct.pack_into("!H", result, 10, arcount - 1)
            return bytes(result)
        header_tail = bytearray(packet[type_offset:data_start])
        struct.pack_into("!H", header_tail, 8, len(options))
        return packet[:type_offset] + bytes(header_tail) + bytes(options) + packet[end:]
    return packet


def error_response(query: bytes, rcode: int) -> bytes:
    if len(query) < 12:
        return b""
    request_flags = struct.unpack_from("!H", query, 2)[0]
    flags = 0x8000 | (request_flags & 0x0100) | 0x0080 | (rcode & 0xF)
    qdcount = struct.unpack_from("!H", query, 4)[0]
    end = 12
    if qdcount == 1:
        try:
            end = parse_question(query).end
        except (ValueError, UnicodeError):
            qdcount = 0
            end = 12
    header = struct.pack("!HHHHHH", struct.unpack_from("!H", query, 0)[0], flags, qdcount, 0, 0, 0)
    return header + query[12:end]


def _decision_request(domain: str, device_token: str | None = None) -> dict:
    endpoint = os.environ["DNS_DEVICE_DECISION_URL"] if device_token else os.environ["DNS_DECISION_URL"]
    if urlparse(endpoint).scheme != "https":
        raise RuntimeError("DNS policy endpoint must use HTTPS")
    token = os.environ["DNS_SERVICE_TOKEN"]
    payload = json.dumps({"domain": domain}).encode()
    request = urllib.request.Request(
        endpoint,
        data=payload,
        headers={"Content-Type": "application/json", **({"x-device-token":device_token} if device_token else {"x-dns-service-token": token})},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=4) as response:
        if response.status != 200:
            raise RuntimeError("policy service unavailable")
        return json.loads(response.read(16_384))


def _policy_health_request() -> bool:
    endpoint = os.environ["DNS_DECISION_URL"]
    if urlparse(endpoint).scheme != "https":
        return False
    token = os.environ["DNS_SERVICE_TOKEN"]
    request = urllib.request.Request(endpoint, headers={"x-dns-service-token": token}, method="GET")
    with urllib.request.urlopen(request, timeout=3) as response:
        return response.status == 200 and json.loads(response.read(4096)).get("status") == "healthy"


/** Obtains the central policy decision for a domain, forwarding the per-device token to the decision endpoint when present. */
async def evaluate(domain: str, device_token: str | None = None) -> dict:
    return await asyncio.wait_for(asyncio.to_thread(_decision_request, domain, device_token), timeout=5)


/** Forwards DNS messages only through the configured TLS upstream; no plaintext/default resolver is selected. */
async def forward_upstream(packet: bytes) -> bytes:
    upstream = os.environ["DNS_UPSTREAM"]
    host, separator, port_text = upstream.rpartition(":")
    if not separator or not host or not port_text.isdigit() or not os.getenv("DNS_UPSTREAM_SERVER_NAME"):
        raise RuntimeError("Encrypted DNS upstream is not fully configured")
    port = int(port_text)
    if not 1 <= port <= 65535:
        raise RuntimeError("DNS upstream port is invalid")
    server_name = os.environ["DNS_UPSTREAM_SERVER_NAME"]
    context = ssl.create_default_context()
    reader, writer = await asyncio.wait_for(asyncio.open_connection(host, port, ssl=context, server_hostname=server_name), timeout=4)
    try:
        writer.write(struct.pack("!H", len(packet)) + packet)
        await asyncio.wait_for(writer.drain(), timeout=3)
        length = struct.unpack("!H", await asyncio.wait_for(reader.readexactly(2), timeout=4))[0]
        return await asyncio.wait_for(reader.readexactly(length), timeout=4)
    finally:
        writer.close()
        try:
            await writer.wait_closed()
        except (ConnectionError, ssl.SSLError):
            pass


/** Handles DNS-over-TLS client connections and applies policy decisions before forwarding requests. */
class DNSOverTLS:
    def __init__(self) -> None:
        self.semaphore = asyncio.Semaphore(int(os.getenv("DNS_MAX_CONCURRENT", "256")))
        self.decisions: dict[str,tuple[float,dict]] = {}

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        async with self.semaphore:
            try:
                for _ in range(1000):
                    prefix = await asyncio.wait_for(reader.readexactly(2), timeout=60)
                    size = struct.unpack("!H", prefix)[0]
                    if size < 12:
                        break
                    query = await asyncio.wait_for(reader.readexactly(size), timeout=5)
                    response = await self.resolve(query)
                    if not response:
                        break
                    writer.write(struct.pack("!H", len(response)) + response)
                    await asyncio.wait_for(writer.drain(), timeout=5)
            except (asyncio.IncompleteReadError, asyncio.TimeoutError, ConnectionError, ssl.SSLError):
                pass
            except Exception:
                logger.exception("DoT request failed")
            finally:
                writer.close()
                try:
                    await writer.wait_closed()
                except (ConnectionError, ssl.SSLError):
                    pass

    async def resolve(self, query: bytes) -> bytes:
        try:
            question = parse_question(query)
            device_token=_read_edns_token(query)
            upstream_query=strip_device_token(query) if device_token else query
            cached=self.decisions.get(question.name)
            if device_token:
                cached=None  # retain per-device decision audit references
            if cached and cached[0]>asyncio.get_running_loop().time():
                decision=cached[1]
            else:
                decision=await evaluate(question.name,device_token)
                if decision.get("decision") in ("allow","block"):
                    if len(self.decisions)>20_000:self.decisions.clear()
                    self.decisions[question.name]=(asyncio.get_running_loop().time()+10,decision)
            kind = decision.get("decision")
            if kind == "block":
                return error_response(upstream_query, 5)  # REFUSED; blocked answer is explicit.
            if kind in ("allow", "temporary_allow"):
                response = await forward_upstream(upstream_query)
                try:
                    validate_response(upstream_query, response)
                    targets = cname_targets(response)
                except (ValueError, UnicodeError) as error:
                    raise RuntimeError("Upstream DNS response is malformed") from error
                for target in targets:
                    target_decision = await evaluate(target, device_token)
                    target_kind = target_decision.get("decision")
                    if target_kind == "block":
                        return error_response(upstream_query, 5)
                    if target_kind not in ("allow", "temporary_allow"):
                        return error_response(upstream_query, 2)
                return response
            return error_response(upstream_query, 2)  # fail closed while policy/classification is unavailable.
        except (ValueError, UnicodeError):
            return error_response(query, 1)  # FORMERR
        except (TimeoutError, urllib.error.URLError, OSError, RuntimeError, KeyError, json.JSONDecodeError):
            logger.warning("DNS policy or upstream resolution unavailable")
            return error_response(query, 2)  # SERVFAIL


/** Exposes gateway and central-policy readiness for deployment health checks. */
async def health_handler(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        request = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=2)
        line = request.split(b"\r\n", 1)[0].decode("latin1")
        headers = {}
        for item in request.split(b"\r\n")[1:]:
            if b":" in item:
                key, value = item.split(b":", 1)
                headers[key.decode("latin1").strip().lower()] = value.decode("latin1").strip()
        expected = os.getenv("DNS_HEALTH_TOKEN", "")
        provided = headers.get("authorization", "")
        authenticated = bool(expected) and hmac.compare_digest(provided, f"Bearer {expected}")
        healthy = authenticated and line.startswith("GET /health ")
        backend = False
        if healthy:
            try:
                backend = await asyncio.wait_for(asyncio.to_thread(_policy_health_request), timeout=4)
            except Exception:
                backend = False
            healthy = backend
        status = 200 if healthy else 503 if authenticated else 401
        result = {"status": "healthy" if healthy else "unhealthy", "backend": "reachable" if backend else "unavailable"}
        body = json.dumps(result).encode()
        writer.write(f"HTTP/1.1 {status} {'OK' if healthy else 'Unavailable'}\r\nContent-Type: application/json\r\nContent-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode() + body)
        await writer.drain()
    except Exception:
        pass
    finally:
        writer.close()
        try:
            await writer.wait_closed()
        except ConnectionError:
            pass


async def main() -> None:
    cert = os.environ["DNS_TLS_CERT_FILE"]
    key = os.environ["DNS_TLS_KEY_FILE"]
    if len(os.getenv("DNS_SERVICE_TOKEN", "")) < 32 or len(os.getenv("DNS_HEALTH_TOKEN", "")) < 32:
        raise RuntimeError("DNS service and health tokens must each contain at least 32 characters.")
    if not os.getenv("DNS_UPSTREAM") or not os.getenv("DNS_UPSTREAM_SERVER_NAME"):
        raise RuntimeError("Set an encrypted DNS upstream and its TLS server name before starting the resolver.")
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    tls.load_cert_chain(cert, key)
    health_tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    health_tls.minimum_version = ssl.TLSVersion.TLSv1_2
    health_tls.load_cert_chain(cert, key)
    dns_server = DNSOverTLS()
    dns = await asyncio.start_server(dns_server.handle, os.getenv("DNS_BIND_HOST", "0.0.0.0"), int(os.getenv("DNS_DOT_PORT", "853")), ssl=tls, ssl_handshake_timeout=5, limit=65537)
    health = await asyncio.start_server(health_handler, os.getenv("HEALTH_BIND_HOST", "0.0.0.0"), int(os.getenv("HEALTH_PORT", "8080")), ssl=health_tls, ssl_handshake_timeout=5, limit=16384)
    logger.info("DNS-over-TLS listener ready; domain values are not logged")
    async with dns, health:
        await asyncio.gather(dns.serve_forever(), health.serve_forever())


if __name__ == "__main__":
    asyncio.run(main())

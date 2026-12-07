/* Censor by Mimi source guide: Standalone DNS-over-TLS gateway and its deployment/test configuration */
import struct
import unittest
from unittest.mock import AsyncMock, patch

from server import DNSOverTLS, DEVICE_TOKEN_OPTION, _read_edns_token, cname_targets, error_response, normalize_domain, parse_question, strip_device_token, validate_response


def query(name: str, qtype: int = 1) -> bytes:
    labels = b"".join(bytes([len(part)]) + part.encode("ascii") for part in name.split(".")) + b"\0"
    return struct.pack("!HHHHHH", 0x1234, 0x0100, 1, 0, 0, 0) + labels + struct.pack("!HH", qtype, 1)


def cname_response(name: str, target: str) -> bytes:
    question = query(name)[12:]
    target_wire = b"".join(bytes([len(part)]) + part.encode("ascii") for part in target.split(".")) + b"\0"
    answer = b"\xc0\x0c" + struct.pack("!HHIH", 5, 1, 60, len(target_wire)) + target_wire
    return struct.pack("!HHHHHH", 0x1234, 0x8180, 1, 1, 0, 0) + question + answer


class DNSPacketTests(unittest.TestCase):
    def test_normalizes_idn_and_case(self):
        self.assertEqual(normalize_domain("ExAmPlE.org."), "example.org")
        self.assertEqual(normalize_domain("münich.example"), "xn--mnich-kva.example")

    def test_reads_dns_question(self):
        result = parse_question(query("example.com", 28))
        self.assertEqual((result.name, result.qtype, result.qclass), ("example.com", 28, 1))

    def test_reads_cname_targets_from_compressed_answer(self):
        self.assertEqual(cname_targets(cname_response("alias.example", "blocked.example")), ["blocked.example"])

    def test_rejects_non_response_and_truncated_answer(self):
        with self.assertRaises(ValueError):
            cname_targets(query("example.com"))
        with self.assertRaises(ValueError):
            cname_targets(cname_response("alias.example", "blocked.example")[:-1])

    def test_validates_upstream_transaction_and_question(self):
        request = query("allowed.example")
        response = struct.pack("!HHHHHH", 0x1234, 0x8180, 1, 0, 0, 0) + request[12:]
        validate_response(request, response)
        bad_id = struct.pack("!HHHHHH", 0x4321, 0x8180, 1, 0, 0, 0) + request[12:]
        wrong_name = struct.pack("!HHHHHH", 0x1234, 0x8180, 1, 0, 0, 0) + query("other.example")[12:]
        for malformed in (bad_id, wrong_name, request):
            with self.assertRaises(ValueError):
                validate_response(request, malformed)

    def test_rejects_malformed_or_multi_question_query(self):
        with self.assertRaises(ValueError):
            parse_question(b"\x00" * 12)
        multi = struct.pack("!HHHHHH", 1, 0, 2, 0, 0, 0)
        with self.assertRaises(ValueError):
            parse_question(multi)

    def test_block_response_is_refused_and_preserves_question(self):
        request = query("example.com")
        response = error_response(request, 5)
        _, flags, questions, answers, authority, additional = struct.unpack_from("!HHHHHH", response)
        self.assertTrue(flags & 0x8000)
        self.assertEqual(flags & 0xF, 5)
        self.assertEqual((questions, answers, authority, additional), (1, 0, 0, 0))
        self.assertEqual(response[12:], request[12:])

    def test_device_token_edns_option_is_removed_before_upstream(self):
        request = query("example.com")
        token = b"ab" * 32
        option = struct.pack("!HH", DEVICE_TOKEN_OPTION, len(token)) + token
        opt = b"\0" + struct.pack("!HHIH", 41, 4096, 0, len(option)) + option
        packet = bytearray(request + opt)
        struct.pack_into("!H", packet, 10, 1)
        self.assertEqual(_read_edns_token(bytes(packet)), token.decode())
        self.assertEqual(strip_device_token(bytes(packet)), request)


class DNSDecisionTests(unittest.IsolatedAsyncioTestCase):
    async def test_blocked_domain_is_refused_without_upstream_request(self):
        resolver = DNSOverTLS()
        request = query("blocked.example")
        with patch("server.evaluate", new=AsyncMock(return_value={"decision": "block"})), \
             patch("server.forward_upstream", new=AsyncMock()) as forward:
            response = await resolver.resolve(request)
        self.assertEqual(struct.unpack_from("!H", response, 2)[0] & 0xF, 5)
        forward.assert_not_awaited()

    async def test_allowed_domain_is_forwarded(self):
        resolver = DNSOverTLS()
        request = query("allowed.example")
        upstream_response = struct.pack("!HHHHHH", 0x1234, 0x8180, 1, 0, 0, 0) + request[12:]
        with patch("server.evaluate", new=AsyncMock(return_value={"decision": "allow"})), \
             patch("server.forward_upstream", new=AsyncMock(return_value=upstream_response)) as forward:
            response = await resolver.resolve(request)
        self.assertEqual(response, upstream_response)
        forward.assert_awaited_once_with(request)

    async def test_blocked_cname_target_is_refused(self):
        resolver = DNSOverTLS()
        request = query("allowed.example")
        upstream_response = cname_response("allowed.example", "blocked.example")
        with patch("server.evaluate", new=AsyncMock(side_effect=[{"decision": "allow"}, {"decision": "block"}])), \
             patch("server.forward_upstream", new=AsyncMock(return_value=upstream_response)):
            response = await resolver.resolve(request)
        self.assertEqual(struct.unpack_from("!H", response, 2)[0] & 0xF, 5)

    async def test_unresolved_cname_target_fails_closed(self):
        resolver = DNSOverTLS()
        request = query("allowed.example")
        upstream_response = cname_response("allowed.example", "unknown.example")
        with patch("server.evaluate", new=AsyncMock(side_effect=[{"decision": "allow"}, {"decision": "pending"}])), \
             patch("server.forward_upstream", new=AsyncMock(return_value=upstream_response)):
            response = await resolver.resolve(request)
        self.assertEqual(struct.unpack_from("!H", response, 2)[0] & 0xF, 2)

    async def test_malformed_upstream_response_fails_closed(self):
        resolver = DNSOverTLS()
        request = query("allowed.example")
        with patch("server.evaluate", new=AsyncMock(return_value={"decision": "allow"})), \
             patch("server.forward_upstream", new=AsyncMock(return_value=b"not dns")):
            response = await resolver.resolve(request)
        self.assertEqual(struct.unpack_from("!H", response, 2)[0] & 0xF, 2)

    async def test_pending_decision_fails_closed_without_upstream_request(self):
        resolver = DNSOverTLS()
        request = query("unknown.example")
        with patch("server.evaluate", new=AsyncMock(return_value={"decision": "pending"})), \
             patch("server.forward_upstream", new=AsyncMock()) as forward:
            response = await resolver.resolve(request)
        self.assertEqual(struct.unpack_from("!H", response, 2)[0] & 0xF, 2)
        forward.assert_not_awaited()

    async def test_temporary_allow_is_rechecked_on_each_request(self):
        resolver = DNSOverTLS()
        request = query("checking.example")
        decision = AsyncMock(return_value={"decision": "temporary_allow"})
        upstream_response = struct.pack("!HHHHHH", 0x1234, 0x8180, 1, 0, 0, 0) + request[12:]
        with patch("server.evaluate", new=decision), \
             patch("server.forward_upstream", new=AsyncMock(return_value=upstream_response)):
            await resolver.resolve(request)
            await resolver.resolve(request)
        self.assertEqual(decision.await_count, 2)


if __name__ == "__main__":
    unittest.main()

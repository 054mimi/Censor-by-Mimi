import struct
import unittest

from server import DEVICE_TOKEN_OPTION, _read_edns_token, error_response, normalize_domain, parse_question, strip_device_token


def query(name: str, qtype: int = 1) -> bytes:
    labels = b"".join(bytes([len(part)]) + part.encode("ascii") for part in name.split(".")) + b"\0"
    return struct.pack("!HHHHHH", 0x1234, 0x0100, 1, 0, 0, 0) + labels + struct.pack("!HH", qtype, 1)


class DNSPacketTests(unittest.TestCase):
    def test_normalizes_idn_and_case(self):
        self.assertEqual(normalize_domain("ExAmPlE.org."), "example.org")
        self.assertEqual(normalize_domain("münich.example"), "xn--mnich-kva.example")

    def test_reads_dns_question(self):
        result = parse_question(query("example.com", 28))
        self.assertEqual((result.name, result.qtype, result.qclass), ("example.com", 28, 1))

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


if __name__ == "__main__":
    unittest.main()

/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class DnsPacketTest {
    private fun query(domain: String): ByteArray {
        val qname = domain.split('.').flatMap { listOf(it.length.toByte()) + it.toByteArray().toList() }.toByteArray() + byteArrayOf(0)
        return ByteBuffer.allocate(12 + qname.size + 4).order(ByteOrder.BIG_ENDIAN)
            .putShort(0x1234.toShort()).putShort(0x0100.toShort()).putShort(1).putShort(0).putShort(0).putShort(0)
            .put(qname).putShort(1).putShort(1).array()
    }

    @Test fun parsesDomainAndAddsAuthenticatedEdnsOption() {
        val request = query("example.com")
        val withToken = DnsPacket.withDeviceToken(request, "ab".repeat(32))
        assertEquals("example.com", DnsPacket.domain(withToken))
        assertEquals(1, ((withToken[10].toInt() and 0xff) shl 8) or (withToken[11].toInt() and 0xff))
        assertEquals(41, ((withToken[request.size + 1].toInt() and 0xff) shl 8) or (withToken[request.size + 2].toInt() and 0xff))
    }

    @Test fun localFailureResponsePreservesQuestionAndMarksServFail() {
        val request=query("example.net")
        val response=DnsPacket.servfail(request)
        assertEquals(request.copyOfRange(12,request.size).toList(),response.copyOfRange(12,response.size).toList())
        assertTrue((response[2].toInt() and 0x80) != 0)
        assertEquals(2,response[3].toInt() and 0x0f)
    }
}

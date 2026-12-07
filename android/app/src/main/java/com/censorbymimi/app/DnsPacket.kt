/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Minimal IPv4/UDP DNS framing. The VPN captures only its virtual DNS address, not general device traffic. */
/** Android client component DnsPacket; coordinates local VPN behavior with the central device and DNS interfaces. */
object DnsPacket {
    private const val DEVICE_TOKEN_OPTION = 65001

    data class CapturedQuery(val sourceAddress: ByteArray, val destinationAddress: ByteArray, val sourcePort: Int, val dns: ByteArray)

    fun parseIpv4UdpDns(packet: ByteArray, size: Int): CapturedQuery? {
        if (size < 28 || packet[0].toInt() ushr 4 != 4) return null
        val headerLength = (packet[0].toInt() and 0x0f) * 4
        if (headerLength < 20 || size < headerLength + 8 || packet[9].toInt() and 0xff != 17) return null
        val fragment = u16(packet, 6)
        if (fragment and 0x3fff != 0) return null
        val sourcePort = u16(packet, headerLength)
        val destinationPort = u16(packet, headerLength + 2)
        if (destinationPort != 53) return null
        val udpLength = u16(packet, headerLength + 4)
        if (udpLength < 20 || headerLength + udpLength > size) return null
        val dns = packet.copyOfRange(headerLength + 8, headerLength + udpLength)
        if (dns.size < 12) return null
        return CapturedQuery(packet.copyOfRange(12, 16), packet.copyOfRange(16, 20), sourcePort, dns)
    }

    fun domain(dns: ByteArray): String {
        require(dns.size >= 17 && u16(dns, 4) == 1) { "Expected a single-question DNS request." }
        var offset = 12
        val labels = mutableListOf<String>()
        while (true) {
            require(offset < dns.size) { "Truncated DNS name." }
            val length = dns[offset++].toInt() and 0xff
            if (length == 0) break
            require(length < 64 && offset + length <= dns.size) { "Invalid DNS label." }
            labels += String(dns, offset, length, Charsets.US_ASCII)
            offset += length
        }
        return labels.joinToString(".").lowercase().also { require(it.contains('.') && it.length <= 253) { "Invalid domain." } }
    }

    fun withDeviceToken(query: ByteArray, token: String): ByteArray {
        require(token.length == 64) { "Invalid device credential." }
        val records = additionalRecords(query)
        val existing = records.firstOrNull { it.type == 41 }
        val option = ByteBuffer.allocate(4 + token.length).order(ByteOrder.BIG_ENDIAN)
            .putShort(DEVICE_TOKEN_OPTION.toShort()).putShort(token.length.toShort()).put(token.toByteArray(Charsets.US_ASCII)).array()
        if (existing == null) {
            val opt = ByteBuffer.allocate(1 + 10 + option.size).order(ByteOrder.BIG_ENDIAN)
                .put(0).putShort(41).putShort(4096).putInt(0).putShort(option.size.toShort()).put(option).array()
            val result = query + opt
            put16(result, 10, u16(query, 10) + 1)
            return result
        }
        val before = query.copyOfRange(existing.rdataStart, existing.end)
        val options = ByteArrayOutputStreamBuilder()
        var index = 0
        while (index + 4 <= before.size) {
            val code = u16(before, index)
            val length = u16(before, index + 2)
            require(index + 4 + length <= before.size) { "Malformed EDNS option." }
            if (code != DEVICE_TOKEN_OPTION) options.append(before.copyOfRange(index, index + 4 + length))
            index += 4 + length
        }
        options.append(option)
        val encoded = options.toByteArray()
        val result = query.copyOfRange(0, existing.rdataStart) + encoded + query.copyOfRange(existing.end, query.size)
        put16(result, existing.rdataStart - 2, encoded.size)
        return result
    }

    fun servfail(query: ByteArray): ByteArray {
        val questionEnd = questionEnd(query)
        val response = query.copyOfRange(0, questionEnd)
        val flags = u16(query, 2)
        put16(response, 2, 0x8000 or (flags and 0x0100) or 0x0080 or 2)
        put16(response, 4, 1); put16(response, 6, 0); put16(response, 8, 0); put16(response, 10, 0)
        return response
    }

    fun refused(query: ByteArray): ByteArray {
        val questionEnd = questionEnd(query)
        val response = query.copyOfRange(0, questionEnd)
        val flags = u16(query, 2)
        put16(response, 2, 0x8000 or (flags and 0x0100) or 0x0080 or 5)
        put16(response, 4, 1); put16(response, 6, 0); put16(response, 8, 0); put16(response, 10, 0)
        return response
    }

    fun buildIpv4UdpResponse(request: CapturedQuery, dnsResponse: ByteArray): ByteArray {
        val ipHeader = 20
        val udpLength = 8 + dnsResponse.size
        val packet = ByteArray(ipHeader + udpLength)
        packet[0] = 0x45
        packet[1] = 0
        put16(packet, 2, packet.size)
        put16(packet, 4, 0)
        put16(packet, 6, 0x4000)
        packet[8] = 64
        packet[9] = 17
        request.destinationAddress.copyInto(packet, 12)
        request.sourceAddress.copyInto(packet, 16)
        put16(packet, 20, 53)
        put16(packet, 22, request.sourcePort)
        put16(packet, 24, udpLength)
        put16(packet, 26, 0) // UDP checksum is optional for IPv4.
        dnsResponse.copyInto(packet, 28)
        put16(packet, 10, ipv4Checksum(packet, ipHeader))
        return packet
    }

    private data class Additional(val type: Int, val rdataStart: Int, val end: Int)
    private fun additionalRecords(packet: ByteArray): List<Additional> {
        require(packet.size >= 12)
        val questions = u16(packet, 4); val answers = u16(packet, 6); val authority = u16(packet, 8); val additional = u16(packet, 10)
        var offset = 12
        repeat(questions) { offset = skipName(packet, offset) + 4 }
        repeat(answers + authority) { offset = skipRecord(packet, offset) }
        val records = mutableListOf<Additional>()
        repeat(additional) {
            val nameEnd = skipName(packet, offset)
            require(nameEnd + 10 <= packet.size)
            val type = u16(packet, nameEnd)
            val length = u16(packet, nameEnd + 8)
            val rdataStart = nameEnd + 10
            val end = rdataStart + length
            require(end <= packet.size)
            records += Additional(type, rdataStart, end)
            offset = end
        }
        return records
    }
    private fun skipRecord(packet: ByteArray, offset: Int): Int { val nameEnd=skipName(packet,offset);require(nameEnd+10<=packet.size);return nameEnd+10+u16(packet,nameEnd+8) }
    private fun skipName(packet: ByteArray, start: Int): Int {
        var offset=start;var returnOffset=-1;var hops=0
        while(true){require(offset<packet.size&&hops++<128);val length=packet[offset].toInt() and 0xff
            if(length==0)return if(returnOffset>=0)returnOffset else offset+1
            if(length and 0xc0==0xc0){require(offset+1<packet.size);if(returnOffset<0)returnOffset=offset+2;offset=((length and 0x3f) shl 8) or (packet[offset+1].toInt() and 0xff);continue}
            require(length<64&&offset+1+length<=packet.size);offset+=length+1
        }
    }
    private fun questionEnd(packet: ByteArray):Int { val end=skipName(packet,12);require(u16(packet,4)==1&&end+4<=packet.size);return end+4 }
    private fun ipv4Checksum(bytes:ByteArray,length:Int):Int { var sum=0L;var i=0;while(i<length){sum+=u16(bytes,i);i+=2};while(sum shr 16>0)sum=(sum and 0xffff)+(sum shr 16);return sum.inv().toInt() and 0xffff }
    private fun u16(bytes:ByteArray,offset:Int)=((bytes[offset].toInt() and 0xff) shl 8) or (bytes[offset+1].toInt() and 0xff)
    private fun put16(bytes:ByteArray,offset:Int,value:Int){bytes[offset]=(value shr 8).toByte();bytes[offset+1]=value.toByte()}
    private class ByteArrayOutputStreamBuilder { private val out=java.io.ByteArrayOutputStream();fun append(value:ByteArray){out.write(value)};fun toByteArray()=out.toByteArray() }
}

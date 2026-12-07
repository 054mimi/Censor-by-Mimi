/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import android.net.VpnService
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.InetSocketAddress
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/** Forwards one DNS message over verified DNS-over-TLS; the protected socket bypasses only this app's own VPN route. */
/** Android client component RemoteDnsTransport; coordinates local VPN behavior with the central device and DNS interfaces. */
class RemoteDnsTransport(private val vpn: VpnService, private val config: DeviceConfig, private val tokens: SecureTokenStore) {
    fun query(request: ByteArray): ByteArray {
        val host = config.dnsHostname
        val ip = config.dnsServerIp
        require(host.isNotBlank() && ip.isNotBlank()) { "DNS resolver settings are incomplete." }
        val token = tokens.read() ?: throw IllegalStateException("This device is not enrolled.")
        val packet = DnsPacket.withDeviceToken(request, token)
        val factory=SSLSocketFactory.getDefault() as SSLSocketFactory
        val raw = factory.createSocket()
        if (!vpn.protect(raw)) { raw.close(); throw IllegalStateException("Could not protect the resolver connection from the local VPN.") }
        raw.connect(InetSocketAddress(ip, 853), 5000)
        val secure = factory.createSocket(raw, host, 853, true) as SSLSocket
        try {
            secure.soTimeout = 6000
            secure.sslParameters = secure.sslParameters.apply {
                endpointIdentificationAlgorithm = "HTTPS"
                serverNames = listOf(SNIHostName(host))
            }
            secure.startHandshake()
            val output = DataOutputStream(secure.outputStream)
            output.writeShort(packet.size)
            output.write(packet)
            output.flush()
            val input = DataInputStream(secure.inputStream)
            val length = input.readUnsignedShort()
            require(length in 12..65535) { "Resolver returned an invalid DNS response." }
            return ByteArray(length).also(input::readFully)
        } finally { secure.close() }
    }
}

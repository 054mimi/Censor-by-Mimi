/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.content.pm.ServiceInfo
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** User-approved DNS-only VPN. Non-DNS traffic is not routed through this TUN interface. */
/** Android client component VpnDnsProxyService; coordinates local VPN behavior with the central device and DNS interfaces. */
class VpnDnsProxyService : VpnService() {
    private val running = AtomicBoolean(false)
    private val packetExecutor = Executors.newSingleThreadExecutor()
    private val syncExecutor: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor()
    @Volatile private var tunnel: ParcelFileDescriptor? = null
    @Volatile private var networkCallbackRegistered = false
    private lateinit var config: DeviceConfig
    private lateinit var tokenStore: SecureTokenStore
    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            if (running.get()) {
                config.lastError = ""
                syncExecutor.execute { syncDeviceStatus() }
            }
        }

        override fun onLost(network: Network) {
            if (running.get()) config.lastError = "Network disconnected. DNS requests fail closed until connectivity returns."
        }
    }

    override fun onCreate() {
        super.onCreate()
        config = DeviceConfig(this)
        tokenStore = SecureTokenStore(this)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopFiltering(); stopSelf(); return START_NOT_STICKY }
        if (running.get()) return START_STICKY
        try {
            require(config.deploymentMode == "vpn") { "Select VPN deployment when enrolling this device." }
            require(config.supabaseUrl.startsWith("https://") && tokenStore.read() != null) { "Complete secure device enrollment first." }
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIFICATION_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED)
            else startForeground(NOTIFICATION_ID, notification())
            val descriptor = Builder()
                .setSession("Censor by Mimi DNS protection")
                .setMtu(1500)
                .addAddress(VPN_DEVICE_IP, 32)
                .addDnsServer(VPN_DNS_IP)
                .addRoute(VPN_DNS_IP, 32)
                .establish() ?: throw IllegalStateException("Android did not create the VPN interface.")
            tunnel = descriptor
            running.set(true)
            serviceRunning = true
            config.lastError = ""
            registerNetworkCallback()
            // Keep the health lease fresh while packet reads block on the TUN descriptor.
            // Each sync is serialized to avoid overlapping requests on cellular links.
            syncExecutor.scheduleWithFixedDelay({ syncDeviceStatus() }, 0, 60, TimeUnit.SECONDS)
            packetExecutor.execute { processPackets(descriptor) }
        } catch (error: Exception) {
            config.lastError = error.message ?: "Protection could not start."
            serviceRunning = false
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf(startId)
        }
        return START_STICKY
    }

    private fun syncDeviceStatus() {
        try {
            val api = DeviceApi(config, tokenStore)
            api.checkIn()
            api.syncPolicy()
        } catch (error: Exception) { config.lastError = error.message ?: "Policy sync failed." }
    }

    private fun registerNetworkCallback() {
        runCatching {
            val manager = getSystemService(ConnectivityManager::class.java)
            manager.registerDefaultNetworkCallback(networkCallback)
            networkCallbackRegistered = true
        }.onFailure { config.lastError = "Network recovery monitoring is unavailable." }
    }

    private fun unregisterNetworkCallback() {
        if (!networkCallbackRegistered) return
        networkCallbackRegistered = false
        runCatching { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(networkCallback) }
    }

    private fun processPackets(descriptor: ParcelFileDescriptor) {
        val input = FileInputStream(descriptor.fileDescriptor)
        val output = FileOutputStream(descriptor.fileDescriptor)
        val buffer = ByteArray(32767)
        val transport = RemoteDnsTransport(this, config, tokenStore)
        while (running.get()) {
            try {
                val length = input.read(buffer)
                if (length <= 0) continue
                val request = DnsPacket.parseIpv4UdpDns(buffer, length) ?: continue
                val result = try { transport.query(request.dns) } catch (error: Exception) {
                    config.lastError = error.message ?: "Resolver connection unavailable."
                    DnsPacket.servfail(request.dns)
                }
                val response = DnsPacket.buildIpv4UdpResponse(request, result)
                output.write(response)
            } catch (_: Exception) {
                if (running.get()) config.lastError = "DNS forwarding stopped unexpectedly."
                break
            }
        }
        runCatching { input.close() }
        runCatching { output.close() }
    }

    private fun stopFiltering() {
        running.set(false)
        serviceRunning = false
        unregisterNetworkCallback()
        runCatching { tunnel?.close() }
        tunnel = null
        stopForeground(STOP_FOREGROUND_REMOVE)
    }

    override fun onRevoke() { stopFiltering(); stopSelf(); super.onRevoke() }
    override fun onDestroy() { stopFiltering(); packetExecutor.shutdownNow(); syncExecutor.shutdownNow(); super.onDestroy() }
    override fun onBind(intent: Intent?) = super.onBind(intent)

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel(CHANNEL_ID, "Website protection", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }
    private fun notification(): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val stop = PendingIntent.getService(this, 1, Intent(this, VpnDnsProxyService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL_ID) else Notification.Builder(this)
        return builder.setSmallIcon(android.R.drawable.ic_lock_lock).setContentTitle("Censor by Mimi DNS tunnel is active")
            .setContentText("DNS requests are routed through your configured resolver and policy.").setContentIntent(open).setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Stop", stop).build()).build()
    }

    companion object {
        @Volatile var serviceRunning: Boolean = false
            private set
        fun isRunning() = serviceRunning
        const val ACTION_STOP = "com.censorbymimi.action.STOP_FILTERING"
        private const val CHANNEL_ID = "censor_protection"
        private const val NOTIFICATION_ID = 1037
        private const val VPN_DEVICE_IP = "10.13.37.2"
        private const val VPN_DNS_IP = "10.13.37.1"
    }
}

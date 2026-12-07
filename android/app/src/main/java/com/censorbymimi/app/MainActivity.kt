/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors

/** Visible setup and protection controls. VPN consent is requested only after the device owner selects Start. */
/** Android client component MainActivity; coordinates local VPN behavior with the central device and DNS interfaces. */
class MainActivity : Activity() {
    private val background = Executors.newSingleThreadExecutor()
    private lateinit var config: DeviceConfig
    private lateinit var tokens: SecureTokenStore
    private lateinit var apiUrl: EditText
    private lateinit var dnsHost: EditText
    private lateinit var dnsIp: EditText
    private lateinit var enrollmentCode: EditText
    private lateinit var consent: CheckBox
    private lateinit var status: TextView
    private lateinit var syncStatus: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        config = DeviceConfig(this)
        tokens = SecureTokenStore(this)
        render()
    }

    override fun onResume() { super.onResume(); if (::status.isInitialized) refreshStatus() }
    override fun onDestroy() { background.shutdownNow(); super.onDestroy() }

    @Deprecated("Uses the platform VPN consent activity result API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_VPN && resultCode == RESULT_OK) startVpnService()
    }

    @Deprecated("Legacy callback retained for compatibility with supported Android API levels")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_NOTIFICATIONS) showStatus("Tap Start protection again after reviewing notification permission.")
    }

    private fun render() {
        val scroll = ScrollView(this)
        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(20), dp(22), dp(28)); setBackgroundColor(0xff080f19.toInt()) }
        scroll.addView(column)
        setContentView(scroll)
        column.addView(label("CENSOR BY MIMI", 11, 0xff4edbd6.toInt(), true))
        column.addView(label("Website protection", 28, 0xffedf4fc.toInt(), true, 12))
        column.addView(label("A transparent DNS filtering client. Your device owner controls enrollment and VPN access.", 13, 0xff9aacc0.toInt(), false, 3))
        status = label("Checking local protection status…", 13, 0xffdce8f4.toInt(), true, 18)
        column.addView(status)
        syncStatus = label("No policy synchronization recorded.", 11, 0xff9aacc0.toInt(), false, 2)
        column.addView(syncStatus)

        column.addView(section("1 · Connect to your Censor by Mimi project"))
        apiUrl = edit("Supabase project URL (https://…)", config.supabaseUrl)
        column.addView(apiUrl)
        enrollmentCode = edit("One-time device enrollment token", "")
        column.addView(enrollmentCode)
        column.addView(button("Enroll this device") { enroll() })

        column.addView(section("2 · Configure the DNS resolver"))
        dnsHost = edit("DNS-over-TLS hostname", config.dnsHostname)
        column.addView(dnsHost)
        dnsIp = edit("DNS resolver IPv4 address", config.dnsServerIp)
        column.addView(dnsIp)
        column.addView(button("Save connection settings") { saveSettings() })
        column.addView(button("Synchronize policy now") { syncPolicy() })

        column.addView(section("3 · Start protection"))
        column.addView(label("VPN mode routes DNS requests only to the approved local filter. DNS payloads travel to the configured resolver over verified DNS-over-TLS. Other network traffic is not tunneled by this app.", 11, 0xff9aacc0.toInt(), false, 4))
        consent = CheckBox(this).apply {
            text = "I understand and authorize this app to handle device DNS requests using Android VPN permission."
            setTextColor(0xffdbe7f4.toInt()); textSize = 12f
        }
        column.addView(consent)
        column.addView(button("Start protection") { requestProtection() })
        column.addView(button("Stop protection") { stopService(Intent(this, VpnDnsProxyService::class.java).setAction(VpnDnsProxyService.ACTION_STOP)); refreshStatus() })
        column.addView(button("Open Android VPN settings") { startActivity(Intent(Settings.ACTION_VPN_SETTINGS)) })
        column.addView(button("Open Private DNS settings") { openPrivateDnsSettings() })
        column.addView(label("Private DNS is configured manually by the device owner. Private DNS mode and the app's VPN mode are separate options. Encrypted DNS inside some apps can bypass ordinary DNS filtering.", 10, 0xff71869d.toInt(), false, 10))
    }

    private fun enroll() {
        saveConnectionFields()
        val token = enrollmentCode.text.toString().trim()
        if (token.length != 64) { showStatus("Paste the active one-time token from the administrator. Tokens expire after one hour."); return }
        runBackground("Creating a secure device credential…") {
            val result = DeviceApi(config, tokens).claim(token)
            enrollmentCode.setText("")
            "Device enrolled as ${result.optString("deviceName")}. Deployment: ${result.optString("deploymentMode")}."
        }
    }

    private fun syncPolicy() {
        saveConnectionFields()
        if (tokens.read() == null) { showStatus("Enroll this device before synchronizing a policy."); return }
        runBackground("Synchronizing approved filtering policy…") {
            val api = DeviceApi(config, tokens)
            api.checkIn()
            val policy = api.syncPolicy()
            val protection = when {
                !policy.has("protectionEnabled") || policy.isNull("protectionEnabled") -> "global protection is not configured; DNS fails closed"
                policy.optBoolean("protectionEnabled") -> "global protection is enabled"
                else -> "global protection is paused; DNS is allowed"
            }
            "Policy synchronized at ${policy.optString("syncedAt")}. ${policy.optJSONArray("categories")?.length() ?: 0} categories, ${policy.optJSONArray("overrides")?.length() ?: 0} domain overrides cached; $protection."
        }
    }

    private fun saveSettings() {
        saveConnectionFields()
        val validIp = Regex("^(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)){3}$").matches(config.dnsServerIp)
        if (config.dnsHostname.isBlank() || !validIp) { showStatus("Enter the resolver hostname and its numeric IPv4 address."); return }
        showStatus("Connection settings saved on this device.")
    }

    private fun saveConnectionFields() {
        config.supabaseUrl = apiUrl.text.toString()
        config.dnsHostname = dnsHost.text.toString()
        config.dnsServerIp = dnsIp.text.toString()
    }

    private fun requestProtection() {
        saveConnectionFields()
        if (!consent.isChecked) { showStatus("Select the consent checkbox before starting the local VPN."); return }
        if (config.deploymentMode == "private_dns") { openPrivateDnsSettings(); return }
        if (config.deploymentMode != "vpn") { showStatus("Enroll the device and select the VPN deployment mode."); return }
        if (config.dnsHostname.isBlank() || config.dnsServerIp.isBlank() || tokens.read() == null) { showStatus("Complete enrollment and resolver configuration first."); return }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS); return
        }
        val prepare = VpnService.prepare(this)
        if (prepare != null) startActivityForResult(prepare, REQUEST_VPN) else startVpnService()
    }

    private fun startVpnService() {
        val intent = Intent(this, VpnDnsProxyService::class.java)
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
        showStatus("Protection requested. Android will show an ongoing notification while the local VPN is active.")
    }

    private fun openPrivateDnsSettings() {
        val host = config.dnsHostname
        showStatus(if (host.isBlank()) "Enter the administrator-provided DNS hostname first." else "In Network & internet settings, open Private DNS and enter this provider hostname: $host")
        startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS))
    }

    private fun refreshStatus() {
        status.text = if (VpnDnsProxyService.isRunning()) "Protection service is running · DNS-only local VPN" else "Protection is off"
        syncStatus.text = buildString { append(if (config.lastSyncAt.isNotBlank()) "Last policy sync: ${config.lastSyncAt}" else "No policy synchronization recorded.");if(config.lastError.isNotBlank())append("\nLast connection issue: ${config.lastError}") }
    }

    private fun runBackground(startMessage: String, task: () -> String) {
        showStatus(startMessage)
        background.execute {
            val message = runCatching(task).onFailure { config.lastError = it.message ?: "Request failed." }.getOrElse { "Request failed · ${it.message}" }
            runOnUiThread { showStatus(message); syncStatus.text = if (config.lastSyncAt.isBlank()) "No policy synchronization recorded." else "Last policy sync: ${config.lastSyncAt}" }
        }
    }

    private fun showStatus(message: String) { status.text = message }
    private fun section(text: String) = label(text, 14, 0xff58ded9.toInt(), true, 18)
    private fun label(text: String, size: Int, color: Int, bold: Boolean, top: Int = 0) = TextView(this).apply { this.text=text; textSize=size.toFloat(); setTextColor(color); if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD); setPadding(0, dp(top), 0, dp(5)) }
    private fun edit(hintText: String, value: String) = EditText(this).apply {
        hint=hintText; setText(value); textSize=13f; setSingleLine(true); setTextColor(0xffedf4fc.toInt()); setHintTextColor(0xff71869d.toInt()); setPadding(dp(12),dp(7),dp(12),dp(7));
        backgroundTintList=android.content.res.ColorStateList.valueOf(0xff33465a.toInt()); layoutParams=LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,dp(48)).apply{bottomMargin=dp(7)}
    }
    private fun button(text: String, action: () -> Unit) = Button(this).apply {
        this.text=text; setTextColor(0xffeaffff.toInt()); setOnClickListener { action() }; layoutParams=LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,dp(48)).apply{bottomMargin=dp(7)}
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    companion object { private const val REQUEST_VPN=122; private const val REQUEST_NOTIFICATIONS=123 }
}

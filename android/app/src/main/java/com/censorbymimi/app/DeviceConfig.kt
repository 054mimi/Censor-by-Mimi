/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

/** Stores non-secret endpoint and policy configuration in app-private storage. Device credentials live in SecureTokenStore. */
/** Android client component DeviceConfig; coordinates local VPN behavior with the central device and DNS interfaces. */
class DeviceConfig(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("device_config", Context.MODE_PRIVATE)

    var supabaseUrl: String
        get() = prefs.getString("supabase_url", "") ?: ""
        set(value) { prefs.edit().putString("supabase_url", value.trim().trimEnd('/')).apply() }
    var dnsHostname: String
        get() = prefs.getString("dns_hostname", "") ?: ""
        set(value) { prefs.edit().putString("dns_hostname", value.trim().lowercase()).apply() }
    var dnsServerIp: String
        get() = prefs.getString("dns_server_ip", "") ?: ""
        set(value) { prefs.edit().putString("dns_server_ip", value.trim()).apply() }
    var deviceId: String
        get() = prefs.getString("device_id", "") ?: ""
        set(value) { prefs.edit().putString("device_id", value).apply() }
    var deploymentMode: String
        get() = prefs.getString("deployment_mode", "") ?: ""
        set(value) { prefs.edit().putString("deployment_mode", value).apply() }
    var policySnapshot: String
        get() = prefs.getString("policy_snapshot", "") ?: ""
        set(value) { prefs.edit().putString("policy_snapshot", value).apply() }
    var lastSyncAt: String
        get() = prefs.getString("last_sync_at", "") ?: ""
        set(value) { prefs.edit().putString("last_sync_at", value).apply() }
    var lastError: String
        get() = prefs.getString("last_error", "") ?: ""
        set(value) { prefs.edit().putString("last_error", value.take(300)).apply() }

    fun snapshot(): JSONObject = runCatching { JSONObject(policySnapshot) }.getOrElse { JSONObject() }
}

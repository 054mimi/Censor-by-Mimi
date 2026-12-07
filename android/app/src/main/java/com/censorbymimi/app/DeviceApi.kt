/* Censor by Mimi source guide: Standalone Android VPN client and its build/runtime configuration */
package com.censorbymimi.app

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI

/** HTTPS client for Supabase Edge Function device endpoints. It never embeds an administrator or service-role key. */
/** Android client component DeviceApi; coordinates local VPN behavior with the central device and DNS interfaces. */
class DeviceApi(private val config: DeviceConfig, private val credentials: SecureTokenStore) {
    fun claim(enrollmentToken: String): JSONObject {
        val payload = JSONObject().put("enrollmentToken", enrollmentToken)
        val result = request("device-claim", "POST", payload, deviceToken = null)
        val token = result.getString("deviceToken")
        credentials.save(token)
        config.deviceId = result.getString("deviceId")
        config.deploymentMode = result.getString("deploymentMode")
        return result
    }

    fun checkIn(): JSONObject = request("device-checkin", "POST", JSONObject(), credentials.read())

    fun syncPolicy(): JSONObject {
        val result = request("device-policy-sync", "GET", null, credentials.read())
        config.policySnapshot = result.toString()
        config.lastSyncAt = result.optString("syncedAt")
        config.lastError = ""
        return result
    }

    private fun request(function: String, method: String, body: JSONObject?, deviceToken: String?): JSONObject {
        val base = config.supabaseUrl.trimEnd('/')
        require(base.startsWith("https://", ignoreCase = true)) { "The backend URL must use HTTPS." }
        val uri = URI(base)
        require(uri.host != null && uri.userInfo == null && uri.query == null && uri.fragment == null) { "Enter a valid HTTPS Supabase project URL." }
        val connection = (URI("$base/functions/v1/$function").toURL().openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 8000
            readTimeout = 10000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json")
            if (!deviceToken.isNullOrBlank()) setRequestProperty("x-device-token", deviceToken)
            if (body != null) doOutput = true
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText().take(65536) }.orEmpty()
            if (code !in 200..299) throw IllegalStateException(JSONObject(response.ifBlank { "{}" }).optString("error", "Device service returned HTTP $code."))
            return JSONObject(response)
        } finally { connection.disconnect() }
    }
}

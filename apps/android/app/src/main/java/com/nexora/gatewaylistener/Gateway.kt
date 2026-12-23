package com.nexora.gatewaylistener

import android.content.Context
import android.os.BatteryManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class RejectedException(message: String) : Exception(message)

/** Everything the phone says to the gateway. Call from a background thread. */
object Gateway {
    val background = Executors.newSingleThreadExecutor()
    private val sending = Any()

    enum class Delivery { DONE, RETRY }

    /** Exchanges the one-time code for this phone's own token. */
    fun pair(context: Context, link: PairingLink) {
        val (status, body) = post(link.gateway, "/api/device/pair", null, JSONObject().apply {
            put("code", link.code)
            put("name", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            put("appVersion", BuildConfig.VERSION_NAME)
        })
        if (status != 201) throw RejectedException(body.optString("error", "HTTP $status"))
        Store.get(context).connect(link.gateway, body.getString("token"))
    }

    /** Sends queued messages in order and keeps each one until it is accepted. */
    fun deliver(context: Context): Delivery = synchronized(sending) {
        val store = Store.get(context)
        while (true) {
            val gateway = store.gateway ?: return Delivery.DONE
            val token = store.token ?: return Delivery.DONE
            if (store.isRevoked) return Delivery.DONE
            val next = store.nextMessage() ?: return Delivery.DONE
            val status = try {
                post(gateway, "/api/device/messages", token, JSONObject().apply {
                    put("eventId", next.eventId)
                    put("source", next.source)
                    put("sender", next.sender)
                    put("message", next.message)
                    put("receivedAt", next.receivedAt)
                }).first
            } catch (e: IOException) {
                return Delivery.RETRY
            }
            when (status) {
                in 200..299 -> {
                    store.remove(next.eventId)
                    store.lastSentAt = System.currentTimeMillis()
                }
                400 -> store.remove(next.eventId) // malformed: sending it again cannot help
                401 -> store.isRevoked = true
                else -> return Delivery.RETRY
            }
        }
        @Suppress("UNREACHABLE_CODE")
        Delivery.DONE
    }

    /** Reports health and the chosen banks. Returns false when the gateway is unreachable. */
    fun heartbeat(context: Context): Boolean {
        val store = Store.get(context)
        val gateway = store.gateway ?: return false
        val token = store.token ?: return false
        val battery = context.getSystemService(BatteryManager::class.java)
            ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
        return try {
            val (status, _) = post(gateway, "/api/device/heartbeat", token, JSONObject().apply {
                put("appVersion", BuildConfig.VERSION_NAME)
                if (battery in 0..100) put("batteryPercent", battery)
                put("queuedMessages", store.queuedCount())
                put("smsSenders", JSONArray(store.smsSenders))
                put("appPackages", JSONArray(store.appPackages))
                put("problem", Permissions.problem(context) ?: "")
            })
            if (status == 401) store.isRevoked = true
            status in 200..299
        } catch (e: IOException) {
            false
        }
    }

    private fun post(gateway: String, path: String, token: String?, body: JSONObject): Pair<Int, JSONObject> {
        val connection = URL(gateway + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 15_000
            connection.readTimeout = 25_000
            connection.instanceFollowRedirects = false
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
            val status = connection.responseCode
            val stream = if (status < 400) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            return status to (runCatching { JSONObject(text) }.getOrNull() ?: JSONObject())
        } finally {
            connection.disconnect()
        }
    }
}

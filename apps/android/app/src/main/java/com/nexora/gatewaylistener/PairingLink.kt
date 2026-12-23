package com.nexora.gatewaylistener

import java.net.URI
import java.net.URLDecoder

/** Address and one-time code from the dashboard QR, in either form it can arrive. */
data class PairingLink(val gateway: String, val code: String) {
    val isSecure get() = gateway.startsWith("https://")

    companion object {
        private val CODE = Regex("[a-f0-9]{32}")

        /** Accepts `https://host/pair#CODE` and `ipgpair://pair?u=https://host&c=CODE`. */
        fun parse(raw: String): PairingLink? {
            val text = raw.trim()
            val (address, code) = if (text.startsWith("ipgpair://pair?")) {
                val query = text.substringAfter('?').split('&').associate {
                    it.substringBefore('=') to URLDecoder.decode(it.substringAfter('=', ""), "UTF-8")
                }
                (query["u"] ?: return null) to (query["c"] ?: return null)
            } else {
                text.substringBefore("/pair#", "") to text.substringAfter("/pair#", "")
            }
            if (!CODE.matches(code)) return null
            val uri = runCatching { URI(address) }.getOrNull() ?: return null
            if (uri.scheme !in setOf("http", "https") || uri.host.isNullOrEmpty()) return null
            if (uri.userInfo != null || uri.query != null || uri.fragment != null) return null
            return PairingLink(address.trimEnd('/'), code)
        }
    }
}

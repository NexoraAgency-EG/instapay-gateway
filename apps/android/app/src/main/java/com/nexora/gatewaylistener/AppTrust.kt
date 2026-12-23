package com.nexora.gatewaylistener

import android.app.Notification
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Telephony

/**
 * A notification proves a payment only if the bank wrote it. Messaging, mail and
 * browser apps show text written by anyone, so they may never be used as a bank.
 */
object AppTrust {
    private val showsOthersText = Regex(
        "whatsapp|telegram|messag|\\bsms\\b|truecaller|viber|signal|discord|slack|skype|wechat|tencent" +
            "|facebook|instagram|snapchat|\\bmail|gmail|outlook|browser|chrome|firefox|opera" +
            "|com\\.microsoft\\.appmanager|imoim|\\bline\\b",
        RegexOption.IGNORE_CASE,
    )

    fun isKnownMessenger(packageName: String) = showsOthersText.containsMatchIn(packageName)

    /** Installed apps that can send SMS or mail, or open any web page. */
    fun messengers(context: Context): Set<String> {
        val packages = context.packageManager
        val handlers = listOf(
            Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:")),
            Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")),
            Intent(Intent.ACTION_VIEW, Uri.parse("http://example.com")).addCategory(Intent.CATEGORY_BROWSABLE),
        ).flatMap { packages.queryIntentActivities(it, PackageManager.MATCH_ALL) }
            .map { it.activityInfo.packageName }
        return (handlers + listOfNotNull(Telephony.Sms.getDefaultSmsPackage(context))).toSet()
    }

    fun mayBeBank(context: Context, packageName: String, messengers: Set<String>): Boolean {
        if (isKnownMessenger(packageName) || packageName in messengers) return false
        val info = runCatching { context.packageManager.getApplicationInfo(packageName, 0) }.getOrNull()
        return info == null || info.category != ApplicationInfo.CATEGORY_SOCIAL
    }

    fun isConversation(notification: Notification) =
        notification.category in setOf(Notification.CATEGORY_MESSAGE, Notification.CATEGORY_EMAIL) ||
            notification.extras.containsKey(Notification.EXTRA_MESSAGES)
}

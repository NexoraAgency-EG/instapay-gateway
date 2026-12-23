package com.nexora.gatewaylistener

import android.app.Notification
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** Bank SMS. The sender name can be faked, so the gateway trusts these only up to a limit. */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        // One long SMS arrives as several parts.
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        val sender = parts.firstOrNull()?.displayOriginatingAddress?.trim() ?: return
        val text = parts.joinToString("") { it.displayMessageBody.orEmpty() }.trim()
        val sentAt = parts.first().timestampMillis

        val store = Store.get(context)
        store.rememberSender(sender)
        if (!store.isPaired || !MessageFilter.isChosen(sender, store.smsSenders)) return
        if (!MessageFilter.mayForward(text)) return

        val pending = goAsync()
        Gateway.background.execute {
            try {
                // The arrival time is used because an SMS center's clock may be wrong;
                // the sent time only tells two identical messages apart.
                if (store.enqueue("SMS", sender, text, System.currentTimeMillis(), sentAt)) {
                    Work.sendSoon(context)
                }
            } finally {
                pending.finish()
            }
        }
    }
}

/** Bank app notifications. Android reports the posting app, which an SMS cannot fake. */
class BankNotificationListener : NotificationListenerService() {
    override fun onListenerConnected() {
        // Catch transfers that arrived while Android had this service stopped.
        runCatching { activeNotifications }.getOrNull()?.forEach(::handle)
    }

    override fun onNotificationPosted(notification: StatusBarNotification) = handle(notification)

    private fun handle(sbn: StatusBarNotification) {
        val store = Store.get(this)
        if (!store.isPaired || !MessageFilter.isChosen(sbn.packageName, store.appPackages)) return
        if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        if (AppTrust.isConversation(sbn.notification)) return
        if (!AppTrust.mayBeBank(this, sbn.packageName, AppTrust.messengers(this))) return

        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val body = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        val text = "$title\n$body".trim()
        if (!MessageFilter.mayForward(text)) return

        val context = applicationContext
        Gateway.background.execute {
            if (store.enqueue("APP", sbn.packageName, text, sbn.postTime, sbn.postTime)) {
                Work.sendSoon(context)
            }
        }
    }
}

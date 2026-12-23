package com.nexora.gatewaylistener

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.PowerManager
import android.provider.Settings

object Permissions {
    fun canReadSms(context: Context) =
        context.checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED

    fun canReadNotifications(context: Context): Boolean {
        val own = ComponentName(context, BankNotificationListener::class.java)
        return Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
            .orEmpty().split(':').any { ComponentName.unflattenFromString(it) == own }
    }

    fun runsInBackground(context: Context) =
        context.getSystemService(PowerManager::class.java)
            .isIgnoringBatteryOptimizations(context.packageName)

    /** What stops payments from being confirmed, in English for the dashboard. */
    fun problem(context: Context): String? {
        val store = Store.get(context)
        return when {
            store.appPackages.isEmpty() && store.smsSenders.isEmpty() ->
                "No bank is chosen in the phone app yet."
            store.appPackages.isNotEmpty() && !canReadNotifications(context) ->
                "The phone app may not read notifications. Open it and allow notification access."
            store.smsSenders.isNotEmpty() && !canReadSms(context) ->
                "The phone app may not read SMS. Open it and allow SMS access."
            else -> null
        }
    }
}

package com.nexora.gatewaylistener

import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

object Work {
    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Schedules a guaranteed delivery, then tries right away on this thread. */
    fun sendSoon(context: Context) {
        val request = OneTimeWorkRequest.Builder(DeliveryWorker::class.java)
            .setConstraints(online)
            .setInitialDelay(20, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork("deliver", ExistingWorkPolicy.REPLACE, request)
        Gateway.deliver(context)
    }

    fun startHeartbeat(context: Context) {
        val request = PeriodicWorkRequest.Builder(HeartbeatWorker::class.java, 15, TimeUnit.MINUTES)
            .setConstraints(online).build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork("heartbeat", ExistingPeriodicWorkPolicy.KEEP, request)
    }

    fun stop(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork("heartbeat")
        WorkManager.getInstance(context).cancelUniqueWork("deliver")
    }
}

class DeliveryWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result =
        if (Gateway.deliver(applicationContext) == Gateway.Delivery.DONE) Result.success()
        else Result.retry()
}

class HeartbeatWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val context = applicationContext
        // Android sometimes drops the listener after an update; ask for it back.
        if (Permissions.canReadNotifications(context)) {
            NotificationListenerService.requestRebind(
                ComponentName(context, BankNotificationListener::class.java)
            )
        }
        Gateway.deliver(context)
        Gateway.heartbeat(context)
        return Result.success()
    }
}

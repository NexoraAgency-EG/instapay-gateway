package com.nexora.gatewaylistener

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.text.format.DateUtils
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import java.io.IOException

class MainActivity : Activity() {
    private lateinit var store: Store

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = Store.get(this)
        setContentView(R.layout.activity_main)

        button(R.id.connect) { askToPair(findViewById<EditText>(R.id.link).text.toString()) }
        button(R.id.allow_sms) { requestSms() }
        button(R.id.allow_notifications) { open(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS) }
        button(R.id.allow_battery) { requestBackground() }
        button(R.id.choose_apps) { chooseApps() }
        button(R.id.choose_senders) { chooseSenders() }
        button(R.id.check_now) { checkConnection(showResult = true) }
        button(R.id.disconnect) { confirmDisconnect() }

        if (savedInstanceState == null) handleLink(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleLink(intent)
    }

    override fun onResume() {
        super.onResume()
        render()
        if (store.isPaired) {
            Work.startHeartbeat(this)
            checkConnection(showResult = false)
        }
    }

    private fun render() {
        val paired = store.isPaired && !store.isRevoked
        text(R.id.connection, if (paired) getString(R.string.connected_to, store.gateway) else getString(R.string.not_connected))
        show(R.id.pairing, !paired)
        show(R.id.paired, paired)
        if (store.isRevoked) message(getString(R.string.revoked))

        val sms = Permissions.canReadSms(this)
        val notifications = Permissions.canReadNotifications(this)
        val background = Permissions.runsInBackground(this)
        show(R.id.allow_sms, !sms)
        show(R.id.allow_notifications, !notifications)
        show(R.id.restricted_help, !sms || !notifications)
        show(R.id.allow_battery, !background)
        show(R.id.permissions_ok, sms && notifications && background)

        val chosen = store.appPackages.map(::appLabel) + store.smsSenders
        text(R.id.chosen, if (chosen.isEmpty()) getString(R.string.none_chosen) else getString(R.string.chosen, chosen.joinToString("، ")))
        text(R.id.queued, getString(R.string.queued, store.queuedCount()))
        val last = store.lastSentAt
        text(R.id.last_sent, getString(R.string.last_sent, if (last == 0L) getString(R.string.never) else DateUtils.getRelativeTimeSpanString(last)))
    }

    // Pairing

    private fun handleLink(intent: Intent) {
        intent.data?.toString()?.let(::askToPair)
    }

    /** Always asks: any web page can open this screen with an address of its own. */
    private fun askToPair(raw: String) {
        val link = PairingLink.parse(raw)
        if (link == null) return message(getString(R.string.bad_link))
        if (!link.isSecure && !BuildConfig.DEBUG) return message(getString(R.string.needs_https))
        AlertDialog.Builder(this)
            .setTitle(R.string.confirm_pair_title)
            .setMessage(getString(R.string.confirm_pair, link.gateway))
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.connect) { _, _ -> pair(link) }
            .show()
    }

    private fun pair(link: PairingLink) {
        message(getString(R.string.connecting))
        Gateway.background.execute {
            val error = try {
                Gateway.pair(this, link)
                null
            } catch (e: RejectedException) {
                e.message
            } catch (e: IOException) {
                getString(R.string.server_unreachable)
            }
            runOnUiThread {
                message(error)
                if (error == null) {
                    findViewById<EditText>(R.id.link).text.clear()
                    Work.startHeartbeat(this)
                    checkConnection(showResult = false)
                }
                render()
            }
        }
    }

    private fun checkConnection(showResult: Boolean) {
        Gateway.background.execute {
            Gateway.deliver(this)
            val ok = Gateway.heartbeat(this)
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                message(if (ok || store.isRevoked) null else getString(R.string.server_unreachable))
                if (ok && showResult) Toast.makeText(this, R.string.check_ok, Toast.LENGTH_SHORT).show()
                render()
            }
        }
    }

    private fun confirmDisconnect() {
        AlertDialog.Builder(this)
            .setMessage(R.string.disconnect_confirm)
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.disconnect) { _, _ ->
                store.disconnect()
                Work.stop(this)
                render()
            }
            .show()
    }

    // Permissions

    private fun requestSms() {
        val asked = getPreferences(MODE_PRIVATE)
        // After a second refusal Android ignores the request, so open its settings instead.
        if (asked.getBoolean("sms", false) && !shouldShowRequestPermissionRationale(Manifest.permission.RECEIVE_SMS)) {
            return open(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, ownUri())
        }
        asked.edit().putBoolean("sms", true).apply()
        requestPermissions(arrayOf(Manifest.permission.RECEIVE_SMS), 1)
    }

    // The app exists to deliver payment messages promptly, which is what the exemption is for.
    @SuppressLint("BatteryLife")
    private fun requestBackground() =
        open(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, ownUri())

    private fun ownUri() = Uri.fromParts("package", packageName, null)

    private fun open(action: String, data: Uri? = null) {
        runCatching { startActivity(Intent(action, data)) }
            .onFailure { runCatching { startActivity(Intent(Settings.ACTION_SETTINGS)) } }
    }

    // Banks

    private fun chooseApps() {
        val messengers = AppTrust.messengers(this)
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = packageManager.queryIntentActivities(launcher, 0)
            .map { it.activityInfo.packageName }.distinct()
            .filter { it != packageName && AppTrust.mayBeBank(this, it, messengers) }
            .map { it to appLabel(it) }
            .sortedWith(compareBy({ it.first !in store.appPackages }, { it.second.lowercase() }))
        choose(R.string.choose_apps, apps.map { it.second }, apps.map { it.first in store.appPackages }) { picked ->
            store.appPackages = picked.map { apps[it].first }.toSet()
        }
    }

    private fun chooseSenders() {
        val names = (store.smsSenders + store.seenSenders).distinctBy(MessageFilter::normalize)
            .sortedWith(compareBy({ it !in store.smsSenders }, { it.lowercase() }))
        val field = EditText(this).apply { hint = getString(R.string.add_sender) }
        choose(R.string.choose_senders, names, names.map { it in store.smsSenders }, field) { picked ->
            val typed = field.text.split(',', '،', '\n').map { it.trim() }.filter { it.isNotEmpty() }
            store.smsSenders = (picked.map { names[it] } + typed).distinctBy(MessageFilter::normalize).toSet()
        }
    }

    private fun choose(title: Int, labels: List<String>, checked: List<Boolean>, extra: View? = null, save: (List<Int>) -> Unit) {
        val state = checked.toBooleanArray()
        AlertDialog.Builder(this)
            .setTitle(title)
            .setMultiChoiceItems(labels.toTypedArray(), state) { _, index, value -> state[index] = value }
            .apply { extra?.let(::setView) }
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.save) { _, _ ->
                save(state.indices.filter { state[it] })
                render()
                checkConnection(showResult = false)
            }
            .show()
    }

    private fun appLabel(name: String): String = runCatching {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(name, 0)).toString()
    }.getOrDefault(name)

    // Views

    private fun button(id: Int, action: () -> Unit) =
        findViewById<Button>(id).setOnClickListener { action() }

    private fun text(id: Int, value: CharSequence) {
        findViewById<TextView>(id).text = value
    }

    private fun show(id: Int, visible: Boolean) {
        findViewById<View>(id).visibility = if (visible) View.VISIBLE else View.GONE
    }

    private fun message(value: String?) {
        text(R.id.message, value.orEmpty())
        show(R.id.message, value != null)
    }
}

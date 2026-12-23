package com.nexora.gatewaylistener

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class QueuedMessage(
    val eventId: String,
    val source: String,
    val sender: String,
    val message: String,
    val receivedAt: Long,
)

/** Settings and the outbox. Messages stay here until the gateway accepts them. */
class Store private constructor(context: Context) :
    SQLiteOpenHelper(context, "listener.db", null, 1) {

    private val prefs = context.getSharedPreferences("listener", Context.MODE_PRIVATE)

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE outbox (event_id TEXT PRIMARY KEY, source TEXT NOT NULL, " +
                "sender TEXT NOT NULL, message TEXT NOT NULL, received_at INTEGER NOT NULL)"
        )
        db.execSQL("CREATE TABLE seen (hash TEXT PRIMARY KEY, seen_at INTEGER NOT NULL)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    // Connection

    val gateway: String? get() = prefs.getString("gateway", null)
    val token: String? get() = prefs.getString("token", null)?.let { runCatching { decrypt(it) }.getOrNull() }
    val isPaired: Boolean get() = gateway != null && prefs.contains("token")

    var isRevoked: Boolean
        get() = prefs.getBoolean("revoked", false)
        set(value) = prefs.edit().putBoolean("revoked", value).apply()

    var lastSentAt: Long
        get() = prefs.getLong("last_sent", 0)
        set(value) = prefs.edit().putLong("last_sent", value).apply()

    fun connect(gateway: String, token: String) {
        // Never deliver messages queued for one gateway to another.
        if (gateway != this.gateway) writableDatabase.delete("outbox", null, null)
        prefs.edit().putString("gateway", gateway).putString("token", encrypt(token))
            .putBoolean("revoked", false).commit()
    }

    fun disconnect() {
        writableDatabase.delete("outbox", null, null)
        prefs.edit().remove("gateway").remove("token").remove("revoked").commit()
    }

    // Chosen banks

    var appPackages: Set<String>
        get() = prefs.getStringSet("apps", emptySet())!!.toSet()
        set(value) = prefs.edit().putStringSet("apps", value).apply()

    var smsSenders: Set<String>
        get() = prefs.getStringSet("senders", emptySet())!!.toSet()
        set(value) = prefs.edit().putStringSet("senders", value).apply()

    /** Names, never phone numbers, that sent an SMS since install: choices for the picker. */
    val seenSenders: Set<String> get() = prefs.getStringSet("seen_senders", emptySet())!!.toSet()

    @Synchronized
    fun rememberSender(sender: String) {
        if (sender.none { it.isLetter() } || seenSenders.size >= 100) return
        prefs.edit().putStringSet("seen_senders", seenSenders + sender).apply()
    }

    // Outbox

    /**
     * Queues a message once. A repeat of the same text within ten minutes is an
     * updated notification, not a second transfer.
     */
    @Synchronized
    fun enqueue(source: String, sender: String, message: String, receivedAt: Long, stamp: Long): Boolean {
        val now = System.currentTimeMillis()
        val content = sha256("$source|$sender|$message")
        val event = sha256("$content|$stamp")
        val db = writableDatabase
        db.delete("seen", "seen_at < ?", arrayOf((now - SEEN_TTL).toString()))
        if (seenAfter(db, content, now - REPEAT_WINDOW) || seenAfter(db, event, 0)) return false
        db.beginTransaction()
        try {
            for (hash in listOf(content, event)) {
                db.insertWithOnConflict("seen", null, ContentValues().apply {
                    put("hash", hash)
                    put("seen_at", now)
                }, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.insertOrThrow("outbox", null, ContentValues().apply {
                put("event_id", event.take(32))
                put("source", source)
                put("sender", sender)
                put("message", message)
                put("received_at", minOf(receivedAt, now))
            })
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return true
    }

    fun nextMessage(): QueuedMessage? =
        readableDatabase.rawQuery(
            "SELECT event_id, source, sender, message, received_at FROM outbox ORDER BY received_at LIMIT 1",
            null,
        ).use {
            if (!it.moveToFirst()) null
            else QueuedMessage(it.getString(0), it.getString(1), it.getString(2), it.getString(3), it.getLong(4))
        }

    fun remove(eventId: String) {
        writableDatabase.delete("outbox", "event_id = ?", arrayOf(eventId))
    }

    fun queuedCount(): Int =
        readableDatabase.rawQuery("SELECT COUNT(*) FROM outbox", null).use {
            it.moveToFirst()
            it.getInt(0)
        }

    private fun seenAfter(db: SQLiteDatabase, hash: String, after: Long) =
        db.rawQuery(
            "SELECT 1 FROM seen WHERE hash = ? AND seen_at > ?", arrayOf(hash, after.toString())
        ).use { it.moveToFirst() }

    private fun sha256(text: String) =
        MessageDigest.getInstance("SHA-256").digest(text.toByteArray())
            .joinToString("") { "%02x".format(it) }

    // The token lets its holder report payments, so it is stored encrypted.

    private fun key(): SecretKey {
        val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keys.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(
                KeyGenParameterSpec.Builder(
                    KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build()
            )
            generateKey()
        }
    }

    private fun encrypt(text: String): String {
        val cipher = Cipher.getInstance(CIPHER).apply { init(Cipher.ENCRYPT_MODE, key()) }
        return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }

    private fun decrypt(text: String): String {
        val bytes = Base64.decode(text, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
        return String(cipher.doFinal(bytes, 12, bytes.size - 12))
    }

    companion object {
        private const val KEY_ALIAS = "gateway-token"
        private const val CIPHER = "AES/GCM/NoPadding"
        private const val REPEAT_WINDOW = 10 * 60_000L
        private const val SEEN_TTL = 48 * 3_600_000L

        @Volatile
        private var instance: Store? = null

        fun get(context: Context): Store = instance ?: synchronized(this) {
            instance ?: Store(context.applicationContext).also { instance = it }
        }
    }
}

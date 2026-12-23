package com.nexora.gatewaylistener

/**
 * Decides on the phone what may leave it. The gateway makes the payment decision;
 * this only keeps private messages, above all one-time passwords, from being sent.
 */
object MessageFilter {
    private val MONEY = Regex(
        "(?:egp|l\\.e|\\ble\\b|جنيه|جني[هة]|ج\\.?\\s?م)|(?:مبلغ|amount)\\s*:?\\s*[\\d٠-٩۰-۹]",
        RegexOption.IGNORE_CASE,
    )
    private val DIGIT = Regex("[\\d٠-٩۰-۹]")
    private val SECRET = Regex(
        "\\botp\\b|one[- ]?time|verification code|security code|activation code|passcode|password|\\bpin\\b" +
            "|كلمة (?:ال)?(?:مرور|سر)|الرقم السري|الرمز السري|رمز (?:ال)?(?:تحقق|تأكيد|تاكيد|تفعيل)" +
            "|كود (?:ال)?(?:تحقق|تأكيد|تاكيد|تفعيل)|لا تشارك",
        RegexOption.IGNORE_CASE,
    )

    fun mayForward(text: String): Boolean =
        DIGIT.containsMatchIn(text) && MONEY.containsMatchIn(text) && !SECRET.containsMatchIn(text)

    /** Same rule as the gateway: whole name, ignoring case and extra spaces. */
    fun isChosen(sender: String, chosen: Set<String>): Boolean {
        val key = normalize(sender)
        return key.isNotEmpty() && chosen.any { normalize(it) == key }
    }

    fun normalize(name: String) = name.trim().replace(Regex("\\s+"), " ").lowercase()
}

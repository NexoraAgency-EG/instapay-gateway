package com.nexora.gatewaylistener

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RulesTest {
    private val code = "0123456789abcdef0123456789abcdef"

    @Test
    fun readsBothPairingLinkForms() {
        val expected = PairingLink("https://pay.example.com", code)
        assertEquals(expected, PairingLink.parse(" https://pay.example.com/pair#$code\n"))
        assertEquals(expected, PairingLink.parse("ipgpair://pair?u=https%3A%2F%2Fpay.example.com&c=$code"))
        assertFalse(PairingLink.parse("http://10.0.2.2:3000/pair#$code")!!.isSecure)
    }

    @Test
    fun refusesBrokenPairingLinks() {
        listOf(
            "", "hello", "https://pay.example.com/pair#short", "https:///pair#$code",
            "ftp://pay.example.com/pair#$code", "https://bank.com@evil.example/pair#$code",
            "ipgpair://pair?u=javascript:alert(1)&c=$code", "ipgpair://pair?c=$code",
        ).forEach { assertNull(it, PairingLink.parse(it)) }
    }

    @Test
    fun forwardsTransfers() {
        listOf(
            "تم إضافة تحويل لحظي لحسابكم رقم 1234 بمبلغ 200.13 جم من AHMED رقم مرجعي 501087662186",
            "تم استلام مبلغ ١٢٥٠٫٢٥ جنيه",
            "You received EGP 1,200.42 via InstaPay",
        ).forEach { assertTrue(it, MessageFilter.mayForward(it)) }
    }

    @Test
    fun keepsPrivateMessagesOnThePhone() {
        listOf(
            "Your OTP is 123456 for a purchase of EGP 200.00",
            "كلمة المرور لمرة واحدة 123456 لعملية بمبلغ 200 جم",
            "رمز التحقق 998877 بمبلغ 50 جنيه لا تشاركه مع أحد",
            "Your appointment is at 10:30",
            "أهلا بك في البنك",
        ).forEach { assertFalse(it, MessageFilter.mayForward(it)) }
    }

    @Test
    fun neverTreatsAMessengerAsABank() {
        listOf(
            "com.google.android.apps.messaging", "com.whatsapp", "com.whatsapp.w4b",
            "org.telegram.messenger", "com.google.android.gm.gmail", "com.android.chrome", "com.truecaller",
        ).forEach { assertTrue(it, AppTrust.isKnownMessenger(it)) }
        listOf("com.egyptianbanks.instapay", "com.cib.mobile", "com.nbe.alahly").forEach {
            assertFalse(it, AppTrust.isKnownMessenger(it))
        }
    }

    @Test
    fun matchesWholeSenderNames() {
        val chosen = setOf("CIB-EG", "e& money")
        assertTrue(MessageFilter.isChosen(" cib-eg", chosen))
        assertTrue(MessageFilter.isChosen("E&  Money", chosen))
        assertFalse(MessageFilter.isChosen("CIB", chosen))
        assertFalse(MessageFilter.isChosen("", chosen))
    }
}

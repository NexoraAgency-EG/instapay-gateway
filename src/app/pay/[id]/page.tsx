"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { InstaPayLogo, NexoraLogo } from "@/components/BrandLogos";

interface CheckoutPayload {
  session: {
    id: string;
    orderRef: string | null;
    title: string;
    description: string | null;
    instapayLink: string | null;
    amount: number;
    payableAmount: number;
    uniqueSuffixPiasters: number;
    currency: string;
    status: "PENDING" | "UNDER_REVIEW" | "PAID" | "EXPIRED" | "REJECTED" | "CANCELLED";
    verificationMethod: string | null;
    customerName: string | null;
    senderIpa: string | null;
    transactionRef: string | null;
    hasReceipt: boolean;
    successUrl: string | null;
    cancelUrl: string | null;
    expiresAt: string;
    paidAt: string | null;
  };
  merchant: {
    merchantName: string;
    ipaAddress: string;
    instapayLink: string | null;
    brandColor: string;
    verificationMode: string;
    qrDataUrl: string;
  };
}

const COPY = {
  en: {
    payWith: "Instant Payment via InstaPay",
    orderSummary: "Order Summary",
    orderRef: "Order Reference",
    baseAmount: "Order Amount",
    uniqueFee: "Auto-Match Cents",
    totalPayable: "Exact Amount to Transfer",
    exactNote: "Transfer the exact amount including piasters for instant auto-verification.",
    step1: "1. Pay via InstaPay App, QR Code, or IPA",
    openAppBtn: "Open InstaPay App to Pay",
    openAppHint: "Opens the InstaPay app directly on your phone",
    copyIpa: "Copy IPA",
    copyAmount: "Copy Amount",
    copied: "Copied!",
    scanQr: "Scan QR code with InstaPay / phone camera",
    step2: "2. Confirm Your Transfer",
    autoHint:
      "If automatic Bank SMS verification is enabled, your order confirms in seconds. You can also submit your reference number or receipt screenshot below:",
    senderIpaLabel: "Your InstaPay Address (IPA) — optional",
    refLabel: "Transaction / Reference Number",
    receiptLabel: "Upload Transfer Screenshot (PNG, JPG)",
    chooseFile: "Choose or drop receipt screenshot",
    submitBtn: "I Have Transferred — Verify Payment",
    submitting: "Verifying & Submitting...",
    waitingReviewTitle: "Payment Under Verification",
    waitingReviewDesc:
      "We received your transfer details. This page updates automatically the moment it is confirmed.",
    paidTitle: "Payment Confirmed!",
    paidDesc: "Thank you! Your InstaPay transfer has been verified successfully.",
    continueMerchant: "Return to Merchant",
    expiredTitle: "Payment Session Expired",
    expiredDesc: "This checkout session has expired. Please request a new payment link.",
    rejectedTitle: "Verification Declined",
    rejectedDesc:
      "We could not verify this transfer. Please double-check your details and resubmit.",
    expiresIn: "Expires in",
    securedBy: "Powered by",
    livePolling: "Listening for instant confirmation...",
  },
  ar: {
    payWith: "دفع فوري عبر إنستاباي (InstaPay)",
    orderSummary: "ملخص الطلب",
    orderRef: "رقم الطلب",
    baseAmount: "قيمة الطلب",
    uniqueFee: "قروش التحقق التلقائي",
    totalPayable: "المبلغ المطلوب تحويله بالضبط",
    exactNote: "يرجى تحويل المبلغ بالضبط شاملة القروش لتأكيد الدفع تلقائياً في ثوانٍ.",
    step1: "١. ادفع عبر تطبيق InstaPay أو QR أو عنوان IPA",
    openAppBtn: "افتح تطبيق InstaPay للدفع الآن",
    openAppHint: "يفتح تطبيق إنستاباي مباشرة على موبايلك لإتمام التحويل",
    copyIpa: "نسخ العنوان",
    copyAmount: "نسخ المبلغ",
    copied: "تم النسخ!",
    scanQr: "أو امسح رمز QR بكاميرا الهاتف",
    step2: "٢. تأكيد التحويل",
    autoHint:
      "في حالة تفعيل التحقق التلقائي برسائل البنك، يتم تأكيد الدفع تلقائياً خلال ثوانٍ. كما يمكنك إرفاق رقم المرجع أو صورة الإيصال:",
    senderIpaLabel: "عنوان إنستاباي الخاص بك (اختياري)",
    refLabel: "رقم المرجع / رقم العملية",
    receiptLabel: "صورة إيصال التحويل (PNG, JPG)",
    chooseFile: "اختر صورة إيصال التحويل",
    submitBtn: "تم التحويل — تأكيد الدفع",
    submitting: "جاري الإرسال والتحقق...",
    waitingReviewTitle: "جاري مراجعة التحويل",
    waitingReviewDesc: "تم استلام بيانات التحويل. سيتم تحديث هذه الصفحة تلقائياً فور التأكيد.",
    paidTitle: "تم تأكيد الدفع بنجاح!",
    paidDesc: "شكراً لك! تم التحقق من تحويل إنستاباي وتفعيل طلبك.",
    continueMerchant: "العودة للمتجر",
    expiredTitle: "انتهت صلاحية جلسة الدفع",
    expiredDesc: "انتهت مدة هذه الجلسة. يرجى طلب رابط دفع جديد من المتجر.",
    rejectedTitle: "تعذر تأكيد التحويل",
    rejectedDesc: "لم نتمكن من مطابقة التحويل. يرجى التأكد من البيانات وإعادة المحاولة.",
    expiresIn: "ينتهي خلال",
    securedBy: "تطوير",
    livePolling: "في انتظار تأكيد التحويل تلقائياً...",
  },
};

export default function CheckoutPage() {
  const params = useParams<{ id: string }>();
  const sessionId = params.id;

  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [data, setData] = useState<CheckoutPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"ipa" | "amount" | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [senderIpa, setSenderIpa] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const t = COPY[lang];

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch(`/api/checkout/${sessionId}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error || "Session not found");
        setLoading(false);
        return;
      }
      const json = (await res.json()) as CheckoutPayload;
      setData(json);
      setError(null);
      setLoading(false);
    } catch {
      setError("Failed to load payment session");
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (!data) return;
    if (data.session.status !== "PENDING" && data.session.status !== "UNDER_REVIEW") {
      return;
    }
    const interval = setInterval(fetchSession, 4000);
    return () => clearInterval(interval);
  }, [data, fetchSession]);

  useEffect(() => {
    if (!data) return;
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(data.session.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [data]);

  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

  const formattedCountdown = useMemo(() => {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [secondsLeft]);

  const copyValue = async (value: string, field: "ipa" | "amount") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleFilePick = (file: File | null) => {
    if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    setReceiptFile(file);
    setReceiptPreviewUrl(file ? URL.createObjectURL(file) : null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      if (senderIpa.trim()) formData.append("senderIpa", senderIpa.trim());
      if (transactionRef.trim()) formData.append("transactionRef", transactionRef.trim());
      if (receiptFile) formData.append("receipt", receiptFile);

      const res = await fetch(`/api/checkout/${sessionId}`, {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSubmitError(json.error || "Submission failed");
      } else {
        await fetchSession();
      }
    } catch {
      setSubmitError("Network error while submitting confirmation");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-4 shadow-md ring-1 ring-slate-200">
          <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
          <span className="text-sm font-medium text-slate-700">Loading InstaPay checkout...</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-lg ring-1 ring-slate-200">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-4 text-lg font-bold text-slate-900">Checkout Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error || "Session not found"}</p>
        </div>
      </div>
    );
  }

  const { session, merchant } = data;
  const isPaid = session.status === "PAID";
  const isUnderReview = session.status === "UNDER_REVIEW";
  const isExpired = session.status === "EXPIRED" || session.status === "CANCELLED";
  const isRejected = session.status === "REJECTED";
  const paymentLink = session.instapayLink || merchant.instapayLink;

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-100 via-slate-100 to-slate-200/70 px-4 py-7 sm:py-11"
    >
      <div className="mx-auto max-w-4xl">
        {/* Branded Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-base font-extrabold text-white shadow-md"
              style={{ backgroundColor: merchant.brandColor || "#5B2D82" }}
            >
              {merchant.merchantName.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">{merchant.merchantName}</h1>
              <p className="text-xs font-medium text-slate-500">{t.payWith}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <InstaPayLogo variant="light" className="hidden h-7 sm:block" />
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "ar" ? "en" : "ar"))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm ring-1 ring-slate-200/90 transition hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-violet-600" />
              {lang === "ar" ? "English" : "العربية"}
            </button>
          </div>
        </div>

        {/* Main 2-column Checkout Card */}
        <div className="overflow-hidden rounded-[28px] bg-white shadow-2xl shadow-violet-950/10 ring-1 ring-slate-200/80 md:grid md:grid-cols-12">
          {/* Summary Column */}
          <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-b from-slate-950 via-[#27134D] to-slate-950 p-7 text-white md:col-span-5">
            <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-orange-500/15 blur-2xl" />

            <div className="relative">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-violet-200 ring-1 ring-white/15">
                  <Sparkles className="h-3 w-3 text-orange-400" />
                  {t.orderSummary}
                </span>
                <InstaPayLogo variant="dark" className="h-6 sm:hidden" />
              </div>

              <h2 className="mt-5 text-xl font-extrabold tracking-tight">{session.title}</h2>
              {session.description && (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {session.description}
                </p>
              )}

              <div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-sm">
                {session.orderRef && (
                  <div className="flex items-center justify-between text-slate-300">
                    <span>{t.orderRef}</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-white">
                      {session.orderRef}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-300">
                  <span>{t.baseAmount}</span>
                  <span className="font-medium">{session.amount.toFixed(2)} EGP</span>
                </div>
                {session.uniqueSuffixPiasters > 0 && (
                  <div className="flex items-center justify-between text-orange-300">
                    <span>{t.uniqueFee}</span>
                    <span className="font-mono">
                      +0.{String(session.uniqueSuffixPiasters).padStart(2, "0")} EGP
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-5 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
                <div className="text-xs font-medium text-violet-200">{t.totalPayable}</div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-3xl font-black tracking-tight text-white">
                    {session.payableAmount.toFixed(2)}
                    <span className="mx-1.5 text-sm font-bold text-orange-400">EGP</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(session.payableAmount.toFixed(2), "amount")}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
                  >
                    {copiedField === "amount" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        {t.copied}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {t.copyAmount}
                      </>
                    )}
                  </button>
                </div>
                {session.uniqueSuffixPiasters > 0 && (
                  <p className="mt-2.5 text-xs leading-relaxed text-amber-200/95">{t.exactNote}</p>
                )}
              </div>

              {session.status === "PENDING" && (
                <div className="mt-4 flex items-center gap-2 text-xs text-emerald-300/90">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse-soft" />
                  <span>{t.livePolling}</span>
                </div>
              )}
            </div>

            {/* Co-branded Nexora Footer */}
            <div className="relative mt-8 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
              <a
                href="https://nexora-portal.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 transition hover:text-white"
              >
                <span>{t.securedBy}</span>
                <NexoraLogo variant="dark" className="h-5" />
              </a>
              {session.status === "PENDING" && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-300 ring-1 ring-amber-400/20">
                  <Clock className="h-3.5 w-3.5" />
                  {formattedCountdown}
                </span>
              )}
            </div>
          </div>

          {/* Action Column */}
          <div className="p-7 md:col-span-7">
            {isPaid ? (
              <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-8 ring-emerald-50">
                  <CheckCircle2 className="h-11 w-11" />
                </div>
                <h3 className="mt-5 text-2xl font-extrabold text-slate-900">{t.paidTitle}</h3>
                <p className="mt-2 max-w-sm text-sm text-slate-600">{t.paidDesc}</p>
                <div className="mt-6 w-full max-w-xs rounded-2xl bg-slate-50 p-4 text-xs text-slate-600 ring-1 ring-slate-200">
                  <div className="flex justify-between py-1.5">
                    <span>Session ID</span>
                    <span className="font-mono font-semibold text-slate-900">{session.id}</span>
                  </div>
                  {session.transactionRef && (
                    <div className="flex justify-between py-1.5">
                      <span>Reference</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {session.transactionRef}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between py-1.5">
                    <span>Verified via</span>
                    <span className="font-bold text-emerald-700">
                      {session.verificationMethod || "CONFIRMED"}
                    </span>
                  </div>
                </div>
                {session.successUrl && (
                  <a
                    href={session.successUrl}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-500"
                  >
                    {t.continueMerchant}
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            ) : isUnderReview ? (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-600 ring-8 ring-amber-50">
                  <Loader2 className="h-9 w-9 animate-spin" />
                </div>
                <h3 className="mt-5 text-xl font-extrabold text-slate-900">
                  {t.waitingReviewTitle}
                </h3>
                <p className="mt-2 max-w-sm text-sm text-slate-600">{t.waitingReviewDesc}</p>
                <div className="mt-6 rounded-2xl bg-slate-50 px-5 py-3.5 text-xs text-slate-600 ring-1 ring-slate-200">
                  {session.transactionRef && (
                    <div>
                      Ref: <span className="font-mono font-bold">{session.transactionRef}</span>
                    </div>
                  )}
                  {session.senderIpa && (
                    <div className="mt-1">
                      IPA: <span className="font-mono font-bold">{session.senderIpa}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : isExpired ? (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <Clock className="h-9 w-9" />
                </div>
                <h3 className="mt-5 text-xl font-extrabold text-slate-900">{t.expiredTitle}</h3>
                <p className="mt-2 max-w-sm text-sm text-slate-600">{t.expiredDesc}</p>
                {session.cancelUrl && (
                  <a
                    href={session.cancelUrl}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    {t.continueMerchant}
                  </a>
                )}
              </div>
            ) : (
              <div>
                {isRejected && (
                  <div className="mb-5 flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200">
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <div>
                      <div className="font-bold">{t.rejectedTitle}</div>
                      <div className="mt-0.5 text-xs">{t.rejectedDesc}</div>
                    </div>
                  </div>
                )}

                {/* Step 1: Direct InstaPay App Link + QR + IPA */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900">{t.step1}</h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      IPN Egypt
                    </span>
                  </div>

                  {paymentLink && (
                    <a
                      href={paymentLink}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#3B1464] via-[#5B2D82] to-[#FF6B00] px-5 py-3.5 text-white shadow-lg shadow-violet-700/20 transition hover:brightness-110"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                          <Smartphone className="h-5 w-5 text-white" />
                        </div>
                        <div className={lang === "ar" ? "text-right" : "text-left"}>
                          <div className="text-sm font-extrabold">{t.openAppBtn}</div>
                          <div className="text-[11px] text-white/85">{t.openAppHint}</div>
                        </div>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0" />
                    </a>
                  )}

                  <div className="mt-3.5 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:flex-row sm:items-center">
                    <div className="shrink-0 self-center rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-slate-200">
                      <img
                        src={merchant.qrDataUrl}
                        alt="InstaPay QR Code"
                        className="h-28 w-28"
                      />
                    </div>
                    <div className="flex-1 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 ring-1 ring-slate-200">
                        <span
                          className="truncate font-mono text-sm font-bold text-[#5B2D82]"
                          dir="ltr"
                        >
                          {merchant.ipaAddress}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyValue(merchant.ipaAddress, "ipa")}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-100"
                        >
                          {copiedField === "ipa" ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              {t.copied}
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              {t.copyIpa}
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-slate-500">{t.scanQr}</p>
                    </div>
                  </div>
                </div>

                {/* Step 2: Confirm */}
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{t.step2}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.autoHint}</p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        {t.refLabel}
                      </label>
                      <div className="relative">
                        <Receipt className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          dir="ltr"
                          value={transactionRef}
                          onChange={(e) => setTransactionRef(e.target.value)}
                          placeholder="e.g. IPN49281736"
                          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        {t.senderIpaLabel}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={senderIpa}
                        onChange={(e) => setSenderIpa(e.target.value)}
                        placeholder="yourname@instapay"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {t.receiptLabel}
                    </label>
                    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 transition hover:border-violet-400 hover:bg-violet-50/40">
                      <span className="flex items-center gap-2">
                        <Upload className="h-4 w-4 text-violet-600" />
                        <span>{receiptFile ? receiptFile.name : t.chooseFile}</span>
                      </span>
                      {receiptPreviewUrl && (
                        <img
                          src={receiptPreviewUrl}
                          alt="Preview"
                          className="h-9 w-9 rounded-lg object-cover ring-1 ring-slate-200"
                        />
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>

                  {submitError && (
                    <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                      {submitError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#5B2D82] to-violet-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t.submitting}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        {t.submitBtn}
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Clock, ExternalLink, ImagePlus, XCircle } from "lucide-react";
import { InstaPayLogo, NexoraLogo } from "@/components/BrandLogos";
import { LangSwitch, useLang } from "@/components/LangProvider";
import { Button, ButtonLink, CopyButton, Field, Form, Notice } from "@/components/ui";
import { api, localize } from "@/lib/client";

interface Checkout {
  session: {
    id: string;
    orderRef: string | null;
    title: string;
    description: string | null;
    amount: number;
    payableAmount: number;
    status: "PENDING" | "UNDER_REVIEW" | "PAID" | "EXPIRED" | "REJECTED" | "CANCELLED";
    transactionRef: string | null;
    successUrl: string | null;
    cancelUrl: string | null;
    expiresAt: string;
  };
  merchant: {
    merchantName: string;
    ipaAddress: string;
    instapayLink: string | null;
    qrDataUrl: string;
  };
}

const POLL_MS = 4000;

function Countdown({ until }: { until: string }) {
  const { t } = useLang();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);
  if (left === null) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-muted">
      <Clock aria-hidden className="h-4 w-4" />
      {t("باقي", "Time left")}
      <span dir="ltr" className="font-latin tabular-nums">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </span>
    </span>
  );
}

function CopyRow({ label, value, copy }: { label: string; value: string; copy: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-field bg-soft py-2 pe-2 ps-4">
      <div className="min-w-0">
        <p className="text-xs font-bold text-subtle">{label}</p>
        <p dir="ltr" className="font-latin text-lg font-extrabold leading-snug [overflow-wrap:anywhere] rtl:text-right">
          {value.split(/(?=@)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}
        </p>
      </div>
      <CopyButton text={value} label={copy} className="bg-white text-brand ring-1 ring-line hover:bg-brand-tint" />
    </div>
  );
}

function ReceiptPicker() {
  const { t } = useLang();
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  useEffect(() => () => void (file && URL.revokeObjectURL(file.url)), [file]);
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold">{t("صورة الإيصال", "Receipt screenshot")}</p>
      <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-field border border-dashed border-subtle/50 p-3 text-sm font-bold text-muted transition focus-within:border-brand hover:border-brand hover:bg-brand-tint">
        {file ? (
          <img src={file.url} alt="" className="h-14 w-14 rounded-lg object-cover" />
        ) : (
          <ImagePlus aria-hidden className="ms-1 h-6 w-6 text-brand" />
        )}
        <span className="min-w-0 break-all">{file?.name ?? t("اختار الصورة من موبايلك", "Choose an image")}</span>
        <input
          type="file"
          name="receipt"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            setFile(picked ? { name: picked.name, url: URL.createObjectURL(picked) } : null);
          }}
        />
      </label>
    </div>
  );
}

function Result({
  tone,
  title,
  text,
  children,
}: {
  tone: "good" | "bad";
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  const Icon = tone === "good" ? CheckCircle2 : XCircle;
  return (
    <div role="status" className="rise py-6 text-center">
      <Icon aria-hidden className={`mx-auto h-16 w-16 ${tone === "good" ? "text-good" : "text-bad"}`} strokeWidth={1.6} />
      <h1 className="mt-5 text-2xl">{title}</h1>
      <p className="mx-auto mt-2 max-w-sm text-muted">{text}</p>
      {children && <div className="mt-7">{children}</div>}
    </div>
  );
}

export default function CheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const { lang, t, money } = useLang();
  const [data, setData] = useState<Checkout | null>(null);
  const [problem, setProblem] = useState<"missing" | "offline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<Checkout>(`/api/checkout/${encodeURIComponent(id)}`);
    if (res.ok) {
      setData(res.data);
      setProblem(null);
    } else setProblem(res.status === 404 ? "missing" : "offline");
  }, [id]);

  const status = data?.session.status;
  const inReview = status === "UNDER_REVIEW";
  const isOpen = !status || ["PENDING", "UNDER_REVIEW", "REJECTED"].includes(status);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!isOpen || problem === "missing") return;
    const poll = () => void (!document.hidden && load());
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [isOpen, problem, load]);

  const submit = async (form: FormData) => {
    setError(null);
    const receipt = form.get("receipt");
    if (receipt instanceof File && receipt.size === 0) form.delete("receipt");
    const res = await api(`/api/checkout/${encodeURIComponent(id)}`, { method: "POST", body: form });
    if (!res.ok) setError(localize(res.error, lang));
    await load();
  };

  const s = data?.session;
  const m = data?.merchant;
  const [pounds, piasters] = s ? money(s.payableAmount).split(".") : [];

  return (
    <main className="mx-auto w-full max-w-lg px-3 py-5 sm:py-10">
      <div className="mb-3 flex items-center justify-between px-2">
        <InstaPayLogo />
        <LangSwitch />
      </div>

      <div className="rounded-panel bg-white p-5 shadow-panel ring-1 ring-ink/5 sm:p-8">
        {!data && (
          problem === "missing" ? (
            <Result
              tone="bad"
              title={t("الرابط ده مش متاح", "This link is not available")}
              text={t("اطلب رابط دفع جديد من التاجر.", "Ask the seller for a new payment link.")}
            />
          ) : problem === "offline" ? (
            <Result
              tone="bad"
              title={t("مفيش اتصال", "No connection")}
              text={t("بنحاول تاني كل كام ثانية.", "We keep trying every few seconds.")}
            />
          ) : (
            <p role="status" className="py-24 text-center font-bold text-muted">{t("بنفتح صفحة الدفع", "Opening the payment page")}</p>
          )
        )}

        {s && m && (
          <>
            {s.status === "PAID" && (
              <Result
                tone="good"
                title={t("الدفع اتأكد", "Payment confirmed")}
                text={t(`${m.merchantName} استلم ${money(s.payableAmount)} جنيه.`, `${m.merchantName} received ${money(s.payableAmount)} EGP.`)}
              >
                <dl className="mb-6 space-y-2 rounded-field bg-soft p-4 text-start text-sm">
                  {[
                    [t("الطلب", "Order"), s.title],
                    [t("رقم الأوردر", "Order number"), s.orderRef],
                    [t("رقم العملية", "Reference number"), s.transactionRef],
                  ].filter(([, value]) => value).map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt className="shrink-0 text-muted">{label}</dt>
                      <dd className="font-bold [overflow-wrap:anywhere]"><bdi>{value}</bdi></dd>
                    </div>
                  ))}
                </dl>
                {s.successUrl && <ButtonLink href={s.successUrl} className="w-full">{t("ارجع للمتجر", "Return to the store")}</ButtonLink>}
              </Result>
            )}
            {(s.status === "EXPIRED" || s.status === "CANCELLED") && (
              <Result
                tone="bad"
                title={s.status === "EXPIRED" ? t("وقت الدفع خلص", "This payment has expired") : t("الدفع اتلغى", "This payment was cancelled")}
                text={t(
                  "متحولش على الرابط ده. لو كنت حوّلت بالفعل، ابعت الإيصال للتاجر.",
                  "Do not transfer using this link. If you already did, send the receipt to the seller."
                )}
              >
                {s.cancelUrl && <ButtonLink href={s.cancelUrl} variant="secondary" className="w-full">{t("ارجع للمتجر", "Return to the store")}</ButtonLink>}
              </Result>
            )}

            {isOpen && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <p dir="auto" className="font-extrabold">{m.merchantName}</p>
                  {s.status === "PENDING" && <Countdown until={s.expiresAt} />}
                </div>
                <p dir="auto" className="text-muted">
                  {s.title}
                  {s.orderRef && <span className="text-subtle"> ({s.orderRef})</span>}
                </p>
                {s.description && <p dir="auto" className="mt-1 text-sm text-subtle">{s.description}</p>}

                {inReview && (
                  <div role="status" className="rise mt-6 rounded-card bg-brand-tint p-5">
                    <h1 className="text-xl">{t("بيانات التحويل وصلت", "We have your transfer details")}</h1>
                    <p className="mt-1 text-muted">
                      {t(
                        `التاجر بيراجع تحويل ${money(s.payableAmount)} جنيه. متحولش تاني، والصفحة هتتحدّث لوحدها.`,
                        `The seller is checking your transfer of ${money(s.payableAmount)} EGP. Do not transfer again. This page updates by itself.`
                      )}
                    </p>
                  </div>
                )}
                {s.status === "REJECTED" && (
                  <div className="mt-5">
                    <Notice tone="bad">
                      {t(
                        "التاجر ملقاش التحويل ده. راجع البيانات وابعتها تاني.",
                        "The seller could not find this transfer. Check the details and send them again."
                      )}
                    </Notice>
                  </div>
                )}

                {!inReview && (
                  <>
                    <div className="mt-6">
                      <h1 className="!font-sans text-sm !font-bold !tracking-normal text-muted">
                        {t("حوّل المبلغ ده بالظبط، بالقروش", "Transfer exactly this amount, piasters included")}
                      </h1>
                      <p dir="ltr" className="font-latin text-[3.4rem] font-extrabold leading-tight tracking-tight rtl:text-right">
                        {pounds}
                        <span className="text-brand">.{piasters}</span>
                        <span className="ms-2 text-lg text-subtle">EGP</span>
                      </p>
                      {s.payableAmount !== s.amount && (
                        <p className="text-sm text-muted">
                          {t(
                            `سعر الطلب ${money(s.amount)} جنيه، والقروش الزيادة بتعرّف التاجر إن التحويل ده بتاعك.`,
                            `The order is ${money(s.amount)} EGP. The extra piasters tell the seller this transfer is yours.`
                          )}
                        </p>
                      )}
                    </div>

                    {m.instapayLink && (
                      <ButtonLink href={m.instapayLink} size="lg" className="mt-6 w-full" target="_blank" rel="noopener noreferrer">
                        {t("افتح InstaPay وحوّل", "Open InstaPay and pay")}
                        <ExternalLink aria-hidden className="h-4 w-4" />
                      </ButtonLink>
                    )}
                    <p className="mt-6 text-sm text-muted">
                      {t("في تطبيق InstaPay، ابعت لعنوان InstaPay والصق البيانات دي:", "In the InstaPay app, send to an InstaPay address and paste these:")}
                    </p>
                    <div className="mt-2 space-y-2.5">
                      <CopyRow label={t("المبلغ", "Amount")} value={s.payableAmount.toFixed(2)} copy={t("نسخ", "Copy")} />
                      <CopyRow label={t("عنوان InstaPay", "InstaPay address")} value={m.ipaAddress} copy={t("نسخ", "Copy")} />
                    </div>
                    <details className="group mt-3 rounded-field ring-1 ring-line">
                      <summary className="px-4 py-3 text-sm font-bold text-brand">
                        {t("ادفع من موبايل تاني برمز QR", "Pay from another phone with a QR code")}
                      </summary>
                      <img src={m.qrDataUrl} alt={t("رمز QR لحساب التاجر", "QR code of the seller’s account")} className="mx-auto w-56 pb-4" />
                    </details>
                  </>
                )}

                <div className="mt-8 border-t border-line pt-7">
                  <h2 className="text-xl">
                    {inReview ? t("تعدّل البيانات؟", "Need to correct something?") : t("بعد ما تحوّل", "After you transfer")}
                  </h2>
                  <p className="mb-5 mt-1 text-sm text-muted">
                    {inReview
                      ? t("لو كتبت حاجة غلط أو عايز تضيف الإيصال، ابعتهم من هنا.", "If something was wrong, or you want to add the receipt, send it here.")
                      : t(
                          "سيب الصفحة مفتوحة، ممكن الدفع يتأكد لوحده. لو اتأخر، ابعت رقم العملية أو صورة الإيصال.",
                          "Keep this page open, the payment may confirm by itself. If it takes long, send the reference number or the receipt."
                        )}
                  </p>
                  <Form onSubmit={submit} className="space-y-4">
                    <Field ltr name="transactionRef" label={t("رقم العملية", "Reference number")} maxLength={100} autoComplete="off" inputMode="text" />
                    <Field ltr name="senderIpa" label={t("عنوان InstaPay بتاعك (اختياري)", "Your InstaPay address (optional)")} maxLength={100} autoComplete="off" autoCapitalize="none" />
                    <ReceiptPicker />
                    {error && <Notice tone="bad">{error}</Notice>}
                    <Button type="submit" size="lg" className="w-full">{inReview ? t("ابعت التعديل", "Send correction") : t("أنا حوّلت، راجعوا الدفع", "I have paid, check my transfer")}</Button>
                  </Form>
                  {s.cancelUrl && !inReview && (
                    <a href={s.cancelUrl} className="mt-5 block text-center text-sm font-bold text-muted hover:text-ink hover:underline">
                      {t("إلغاء والرجوع للمتجر", "Cancel and return to the store")}
                    </a>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div className="mt-5 flex items-center justify-center gap-2 text-sm text-subtle">
        {t("تطوير", "Built by")} <NexoraLogo />
      </div>
    </main>
  );
}

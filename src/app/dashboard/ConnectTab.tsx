"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/components/LangProvider";
import { Badge, Button, CopyButton, Field, Form, Modal, Notice, Panel } from "@/components/ui";
import { localize } from "@/lib/client";
import type { TabProps } from "./types";

interface Pairing {
  url: string;
  qrDataUrl: string;
  expiresAt: string;
  warning: string | null;
}

export function ConnectTab({ data, send, ask, notify, reload }: TabProps) {
  const { lang, t, money, when } = useLang();
  const { devices, balances, payButtons, account } = data;
  const [pairing, setPairing] = useState<(Pairing & { known: string[] }) | null>(null);

  useEffect(() => {
    if (!pairing) return;
    if (devices.some((d) => !pairing.known.includes(d.id))) {
      setPairing(null);
      notify(t("الموبايل اتربط", "Phone connected"));
      return;
    }
    const timer = setInterval(() => {
      if (Date.parse(pairing.expiresAt) < Date.now()) setPairing(null);
      else void reload();
    }, 3000);
    return () => clearInterval(timer);
  }, [pairing, devices, notify, reload, t]);

  const startPairing = async () => {
    const result = await send<Pairing>("/api/admin/devices/pairing", "POST");
    if (result) setPairing({ ...result, known: devices.map((d) => d.id) });
  };

  const disconnect = async (id: string, name: string) => {
    const yes = await ask({
      title: t(`تفصل ${name}؟`, `Disconnect ${name}?`),
      text: t("مش هيأكد مدفوعات تاني لحد ما تربطه من جديد.", "It stops confirming payments until you connect it again."),
      confirm: t("افصل الموبايل", "Disconnect phone"),
      danger: true,
    });
    if (yes && (await send(`/api/admin/devices/${id}`, "DELETE"))) await reload();
  };

  const saveBalance = async (form: FormData, element: HTMLFormElement) => {
    const saved = await send("/api/admin/balances", "POST", {
      sender: form.get("sender"),
      balancePiasters: Math.round(Number(form.get("balance")) * 100),
    });
    if (!saved) return;
    element.reset();
    notify(t("الرصيد اتحفظ", "Balance saved"));
    await reload();
  };

  const createButton = async (form: FormData, element: HTMLFormElement) => {
    const created = await send("/api/admin/buttons", "POST", {
      title: form.get("title"),
      amount: Number(form.get("amount")),
      successUrl: form.get("successUrl") || undefined,
    });
    if (!created) return;
    element.reset();
    notify(t("زرار الدفع جاهز", "Payment button created"));
    await reload();
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl">{t("موبايل التأكيد", "Confirmation phone")}</h2>
          <Button size="sm" onClick={startPairing}>{t("اربط موبايل", "Connect a phone")}</Button>
        </div>
        <p className="mt-2 text-sm text-muted">
          {t("موبايل الأندرويد اللي بتوصل عليه رسائل البنك. ", "The Android phone that receives your bank messages. ")}
          {account.androidAppUrl && (
            <a href={account.androidAppUrl} className="font-bold text-brand hover:underline">{t("نزّل التطبيق", "Download the app")}</a>
          )}
        </p>
        {devices.length === 0 && <p className="mt-6 text-muted">{t("لسه مفيش موبايل مربوط.", "No phone connected yet.")}</p>}
        <ul className="mt-4 divide-y divide-line">
          {devices.map((d) => (
            <li key={d.id} className="py-4 text-sm text-muted">
              <div className="flex items-center justify-between gap-3">
                <p dir="auto" className="text-base font-bold text-ink">{d.name}</p>
                <Badge tone={d.online ? "good" : "bad"}>{d.online ? t("متصل", "Online") : t("مش متصل", "Offline")}</Badge>
              </div>
              <p>
                {t("آخر اتصال ", "Last seen ")}{when(d.lastSeenAt)}
                {d.batteryPercent !== null && t(`، البطارية ${d.batteryPercent}%`, `, battery ${d.batteryPercent}%`)}
                {d.queuedMessages > 0 && t(`، ${d.queuedMessages} رسالة مستنية`, `, ${d.queuedMessages} waiting to send`)}
              </p>
              <p className="break-words">
                {t("البنوك: ", "Banks: ")}
                <bdi>{[d.smsSenders, d.appPackages].filter(Boolean).join(", ") || t("لسه متختارتش", "none chosen yet")}</bdi>
              </p>
              {d.problem && <p dir="auto" className="font-bold text-bad">{localize(d.problem, lang)}</p>}
              <Button size="sm" variant="quiet" className="-ms-4 mt-1 !text-bad hover:!bg-bad-tint" onClick={() => disconnect(d.id, d.name)}>
                {t("افصل", "Disconnect")}
              </Button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel>
        <h2 className="text-xl">{t("مطابقة الرصيد", "Balance check")}</h2>
        <p className="mt-2 text-sm text-muted">
          {t(
            "لو رسالة البنك بيظهر فيها الرصيد، اكتب رصيدك دلوقتي من تطبيق البنك. الرسالة اللي رصيدها مكمّل عليه بتتأكد بأي مبلغ، لأن الرسالة المزيفة مش هتعرفه.",
            "If your bank’s SMS shows the balance, enter the balance your bank app shows now. A message that continues it is confirmed at any amount, because a fake one cannot know it."
          )}
        </p>
        <Form onSubmit={saveBalance} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field required ltr name="sender" label={t("اسم البنك في الرسائل", "Bank SMS name")} placeholder="CIB-EG" maxLength={50} />
          <Field required ltr name="balance" type="number" min={0} step="0.01" label={t("الرصيد (جنيه)", "Balance (EGP)")} />
          <Button type="submit" variant="secondary" className="justify-self-start">{t("احفظ الرصيد", "Save balance")}</Button>
        </Form>
        <ul className="mt-4 divide-y divide-line">
          {balances.map((b) => (
            <li key={b.sender} className="flex items-center justify-between gap-3 py-2">
              <bdi className="font-bold">{b.sender}</bdi>
              <span dir="ltr" className="ms-auto font-latin tabular-nums">{money(b.balancePiasters / 100)}</span>
              <Button
                size="sm"
                variant="quiet"
                onClick={async () => {
                  if (await send("/api/admin/balances", "POST", { sender: b.sender, balancePiasters: null })) await reload();
                }}
              >
                {t("امسح", "Remove")}
              </Button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel className="lg:col-span-2">
        <h2 className="text-xl">{t("أزرار وروابط بسعر ثابت", "Fixed-price buttons and links")}</h2>
        <p className="mt-2 text-sm text-muted">
          {t("رابط واحد لعملاء كتير. ابعته على واتساب أو الزق الكود في أي موقع.", "One link for many customers. Send it on WhatsApp or paste the code into any site.")}
        </p>
        <Form onSubmit={createButton} className="mt-5 grid items-end gap-4 md:grid-cols-[1.3fr_8rem_1.3fr_auto]">
          <Field required name="title" label={t("المنتج أو الخدمة", "Product or service")} maxLength={120} />
          <Field required ltr name="amount" type="number" min={1} step="0.01" label={t("السعر (جنيه)", "Price (EGP)")} />
          <Field ltr name="successUrl" type="url" label={t("صفحة بعد الدفع (اختياري)", "Page after payment (optional)")} placeholder="https://" />
          <Button type="submit">{t("اعمل زرار", "Create button")}</Button>
        </Form>
        <ul className="mt-5 divide-y divide-line">
          {payButtons.map((b) => {
            const code = `<script src="${account.gatewayUrl}/button.js" data-button="${b.id}" async></script>`;
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-3">
                <p dir="auto" className={`me-auto font-bold ${b.isActive ? "" : "text-subtle"}`}>
                  {b.title} <span className="font-latin text-muted">({money(b.amountEgp)})</span>
                </p>
                {b.isActive && (
                  <>
                    <CopyButton text={`${account.gatewayUrl}/buy/${b.id}`} label={t("نسخ الرابط", "Copy link")} />
                    <CopyButton text={code} label={t("نسخ كود الموقع", "Copy site code")} />
                  </>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    if (await send("/api/admin/buttons", "PATCH", { id: b.id, isActive: !b.isActive })) await reload();
                  }}
                >
                  {b.isActive ? t("اقفله", "Turn off") : t("شغّله", "Turn on")}
                </Button>
              </li>
            );
          })}
        </ul>
      </Panel>

      {pairing && (
        <Modal title={t("اربط موبايل", "Connect a phone")} onClose={() => setPairing(null)}>
          <p className="text-muted">
            {t(
              "ثبّت التطبيق على الموبايل، وبعدها صوّر الرمز بالكاميرا. الرمز بيشتغل مرة واحدة ولمدة 10 دقايق.",
              "Install the app on the phone, then scan this with its camera. It works once, for 10 minutes."
            )}
          </p>
          <img src={pairing.qrDataUrl} alt={t("رمز ربط الموبايل", "Pairing QR code")} className="mx-auto my-4 w-60" />
          {pairing.warning && <Notice tone="warn">{localize(pairing.warning, lang)}</Notice>}
          <CopyButton text={pairing.url} label={t("نسخ الرابط بدل التصوير", "Copy link instead")} className="mt-3 w-full text-brand hover:bg-brand-tint" />
        </Modal>
      )}
    </div>
  );
}

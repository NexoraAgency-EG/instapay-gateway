"use client";

import { useRef, useState, type ReactNode } from "react";
import { useLang } from "@/components/LangProvider";
import { Button, Field, Form, Notice, Panel } from "@/components/ui";
import { localize } from "@/lib/client";
import { PasswordCard } from "./PasswordCard";
import type { TabProps } from "./types";

function Toggle({ name, label, hint, checked }: { name: string; label: string; hint: string; checked: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-field bg-soft p-4">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 h-5 w-5 shrink-0 accent-brand" />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
    </label>
  );
}

function Group({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <Panel className="grid gap-6 lg:grid-cols-[17rem_1fr] lg:gap-10">
      <div>
        <h2 className="text-xl">{title}</h2>
        <p className="mt-2 text-sm text-muted">{text}</p>
      </div>
      <div className="grid content-start gap-5 sm:grid-cols-2">{children}</div>
    </Panel>
  );
}

export function SettingsTab(props: TabProps) {
  const { data, send, notify, reload } = props;
  const { lang, t } = useLang();
  const [warning, setWarning] = useState<string | null>(null);
  const s = data.settings;
  const limit = s.maxAutoApprovePiasters;

  const save = async (form: FormData) => {
    setWarning(null);
    const max = String(form.get("maxAutoApprove") ?? "").trim();
    const saved = await send<{ telegramWarning: string | null }>("/api/admin/settings", "PATCH", {
      merchantName: form.get("merchantName"),
      ipaAddress: form.get("ipaAddress"),
      instapayLink: form.get("instapayLink"),
      sessionExpiryMinutes: Number(form.get("sessionExpiryMinutes")),
      enableUniqueCents: form.has("enableUniqueCents"),
      autoApproveOnSmsMatch: form.has("autoApproveOnSmsMatch"),
      autoApproveOnOcrMatch: form.has("autoApproveOnOcrMatch"),
      maxAutoApprovePiasters: max === "" ? null : Math.round(Number(max) * 100),
      allowedSmsSenders: form.get("allowedSmsSenders"),
      smsWebhookSecret: form.get("smsWebhookSecret"),
      telegramBotToken: form.get("telegramBotToken"),
      telegramChatId: form.get("telegramChatId"),
      ocrProvider: form.get("ocrProvider"),
      ocrApiKey: form.get("ocrApiKey"),
    });
    if (!saved) return;
    if (saved.telegramWarning) setWarning(localize(saved.telegramWarning, lang));
    notify(t("الإعدادات اتحفظت", "Settings saved"));
    await reload();
  };

  const telegramFields = useRef<HTMLDivElement>(null);
  const testTelegram = async () => {
    const valueOf = (name: string) =>
      telegramFields.current?.closest("form")?.querySelector<HTMLInputElement>(`[name=${name}]`)?.value;
    const sent = await send("/api/admin/telegram/test", "POST", {
      telegramBotToken: valueOf("telegramBotToken"),
      telegramChatId: valueOf("telegramChatId"),
    });
    if (sent) notify(t("اتبعتت. شوف Telegram.", "Sent. Check Telegram."));
  };

  return (
    <div className="space-y-4">
      <Form onSubmit={save} className="space-y-4">
        <Group
          title={t("حساب الاستلام", "Receiving account")}
          text={t("العملاء بيحوّلوا للعنوان ده مباشرة. راجعه حرف حرف.", "Customers transfer straight to this address. Check every letter.")}
        >
          <Field required name="merchantName" label={t("الاسم اللي العميل يشوفه", "Name customers see")} defaultValue={s.merchantName} maxLength={100} />
          <Field required ltr name="ipaAddress" label={t("عنوان InstaPay", "InstaPay address")} defaultValue={s.ipaAddress} placeholder="name@instapay" maxLength={150} autoCapitalize="none" />
          <Field ltr name="instapayLink" type="url" label={t("رابط InstaPay (اختياري)", "InstaPay link (optional)")} defaultValue={s.instapayLink ?? ""} placeholder="https://ipn.eg/S/..." maxLength={500} hint={t("بيفتح التطبيق على حسابك من صفحة الدفع.", "Opens the app on your account from the payment page.")} />
          <Field required ltr name="sessionExpiryMinutes" type="number" min={5} max={1440} label={t("مدة صفحة الدفع (دقيقة)", "Payment page lifetime (minutes)")} defaultValue={s.sessionExpiryMinutes} />
          <div className="sm:col-span-2">
            <Toggle name="enableUniqueCents" checked={s.enableUniqueCents} label={t("قروش مميزة لكل أوردر", "Unique piasters per order")} hint={t("بتزود من 1 لـ99 قرش عشان كل تحويل يتعرف. سيبها شغالة.", "Adds 1 to 99 piasters so each transfer can be recognised. Keep it on.")} />
          </div>
        </Group>

        <Group
          title={t("التأكيد التلقائي", "Automatic confirmation")}
          text={t("اسم مرسل الـSMS ممكن يتزوّر. الحد ده بيحدد أكبر أوردر رسالة زي دي تأكده لوحدها.", "An SMS sender name can be faked. The limit sets the largest order such a message can confirm alone.")}
        >
          <div className="sm:col-span-2">
            <Toggle name="autoApproveOnSmsMatch" checked={s.autoApproveOnSmsMatch} label={t("أكّد لما رسالة البنك تطابق الأوردر", "Confirm when a bank message matches")} hint={t("لو قفلتها، كل عملية هتستنى موافقتك.", "When off, every payment waits for you.")} />
          </div>
          <Field ltr name="maxAutoApprove" type="number" min={0} step="0.01" label={t("أكّد لوحدك لحد (جنيه)", "Confirm alone up to (EGP)")} defaultValue={limit === null ? "" : limit / 100} hint={t("الأكبر بيستنى موافقتك. لو فاضي، أي مبلغ هيتأكد.", "Larger payments wait for you. Empty means any amount is confirmed.")} />
          <Field ltr name="allowedSmsSenders" label={t("أسماء البنك المسموحة", "Allowed bank sender names")} defaultValue={s.allowedSmsSenders} placeholder="CIB-EG, BanK-AlAhly" hint={t("لتطبيقات تحويل الرسائل التانية. موبايل البوابة له اختياراته. لو فاضي، كله بيستنى موافقتك.", "For other SMS forwarders; the gateway phone has its own list. Empty means everything waits for you.")} />
          <Field required ltr name="smsWebhookSecret" type="password" label={t("سر رسائل البنك", "Bank message secret")} defaultValue={s.smsWebhookSecret} minLength={16} autoComplete="off" hint={t("لتطبيقات تحويل الرسائل التانية بس.", "Only for other SMS forwarders.")} />
        </Group>

        <Group
          title={t("موافقة من Telegram", "Approve on Telegram")}
          text={t("اختياري. بتوصلك كل عملية محتاجة مراجعة ومعاها زرار موافقة ورفض.", "Optional. Payments that need review arrive with approve and reject buttons.")}
        >
          {warning && <div className="sm:col-span-2"><Notice tone="warn">{warning}</Notice></div>}
          <Field ltr name="telegramBotToken" type="password" label={t("توكن البوت", "Bot token")} defaultValue={s.telegramBotTokenMasked} autoComplete="off" maxLength={200} />
          <Field ltr name="telegramChatId" label={t("رقم المحادثة (Chat ID)", "Chat ID")} defaultValue={s.telegramChatId ?? ""} placeholder="-100123456789" maxLength={100} />
          <div ref={telegramFields} className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button variant="secondary" onClick={testTelegram}>{t("ابعت رسالة تجربة", "Send a test message")}</Button>
            <p className="text-sm text-muted">{t("بتجرّب التوكن والرقم المكتوبين قبل ما تحفظ. رسائل البوت بالعربي.", "Tries the token and chat ID above before you save. The bot writes in Arabic.")}</p>
          </div>
        </Group>

        <Group
          title={t("قراءة الإيصالات", "Receipt reading")}
          text={t("اختياري. صور إيصالات عملائك هتتبعت لـOpenAI أو Google بمفتاحك أنت، بتكلفتهم.", "Optional. Your customers’ receipt images are sent to OpenAI or Google with your own key, at their prices.")}
        >
          <Field label={t("الخدمة", "Service")}>
            {(p) => (
              <select {...p} name="ocrProvider" defaultValue={s.ocrProvider}>
                <option value="NONE">{t("مقفولة", "Off")}</option>
                <option value="OPENAI_VISION">OpenAI</option>
                <option value="GEMINI_VISION">Google Gemini</option>
              </select>
            )}
          </Field>
          <Field ltr name="ocrApiKey" type="password" label={t("مفتاح الخدمة", "Service key")} defaultValue={s.ocrApiKeyMasked} autoComplete="off" maxLength={300} />
          <div className="sm:col-span-2">
            <Toggle name="autoApproveOnOcrMatch" checked={s.autoApproveOnOcrMatch} label={t("أكّد من صورة الإيصال", "Confirm from the receipt image")} hint={t("الصورة ممكن تتزوّر، فالأحسن تسيبها مقفولة.", "Images can be faked, so it is safer to leave this off.")} />
          </div>
        </Group>

        <div className="sticky bottom-4 z-10 flex justify-end">
          <Button type="submit" size="lg">{t("احفظ الإعدادات", "Save settings")}</Button>
        </div>
      </Form>
      {data.account.role === "merchant" && <PasswordCard {...props} />}
    </div>
  );
}

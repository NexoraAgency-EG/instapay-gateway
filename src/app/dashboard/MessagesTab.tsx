"use client";

import { useState } from "react";
import { useLang } from "@/components/LangProvider";
import { Badge, Button, CopyButton, Field, Form, Notice, Panel, type Tone } from "@/components/ui";
import { api, localize } from "@/lib/client";
import type { TabProps } from "./types";

const SAMPLE = "تم إضافة مبلغ 450.17 جم إلى حسابك عبر انستاباي InstaPay من ahmed@instapay رقم مرجعي IPN992837465";
const TONES: Record<string, Tone> = { MATCHED: "good", UNMATCHED: "warn" };

export function MessagesTab({ data, reload }: TabProps) {
  const { lang, t, money, when } = useLang();
  const [result, setResult] = useState<{ tone: Tone; text: string } | null>(null);
  const endpoint = `${data.account.gatewayUrl}/api/webhooks/sms/${data.account.merchantId}`;

  const names: Record<string, string> = {
    MATCHED: t("اتربطت بأوردر", "Matched"),
    UNMATCHED: t("ملهاش أوردر", "No order"),
    DUPLICATE: t("مكررة", "Duplicate"),
    IGNORED: t("مش تحويل وارد", "Not a deposit"),
  };

  const test = async (form: FormData) => {
    setResult(null);
    const res = await api<{ autoApproved?: boolean; sessionId?: string; logId: string }>(
      `/api/webhooks/sms/${data.account.merchantId}`,
      {
        method: "POST",
        headers: { "x-webhook-secret": data.settings.smsWebhookSecret },
        body: { sender: form.get("sender"), message: form.get("message"), isSimulation: true },
      }
    );
    if (!res.ok) setResult({ tone: "bad", text: localize(res.error, lang) });
    else if (res.data.autoApproved) setResult({ tone: "good", text: t("الأوردر اتأكد تلقائي.", "The order was confirmed automatically.") });
    else if (res.data.sessionId) setResult({ tone: "warn", text: t("الأوردر اتعرف ومستني موافقتك.", "The order was found and waits for your approval.") });
    else setResult({ tone: "neutral", text: t("الرسالة وصلت ومأكدتش أي أوردر. السبب في السجل.", "The message arrived but confirmed no order. The log shows why.") });
    await reload();
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.2fr]">
      <Panel>
        <h2 className="text-xl">{t("جرّب رسالة بنك", "Try a bank message")}</h2>
        <p className="mb-5 mt-2 text-sm text-muted">
          {t(
            "اعمل رابط دفع، واكتب مبلغه بالقروش في الرسالة. التجربة بتأكد الأوردر المطابق فعلًا، فجرّب على أوردر تجريبي.",
            "Create a payment link and put its exact amount in the message. A match really confirms that order, so use a test order."
          )}
        </p>
        <Form onSubmit={test} className="space-y-4">
          <Field required ltr name="sender" label={t("اسم المرسل", "Sender name")} defaultValue={data.settings.allowedSmsSenders.split(",")[0] || "CIB-EG"} maxLength={100} />
          <Field label={t("نص الرسالة", "Message text")}>
            {(props) => <textarea {...props} required dir="auto" name="message" rows={4} maxLength={2000} defaultValue={SAMPLE} />}
          </Field>
          {result && <Notice tone={result.tone}>{result.text}</Notice>}
          <Button type="submit">{t("ابعت رسالة التجربة", "Send test message")}</Button>
        </Form>
        <details className="mt-7 border-t border-line pt-5 text-sm text-muted">
          <summary className="font-bold text-brand">{t("تستخدم تطبيق تاني لتحويل الرسائل؟", "Using another SMS forwarder?")}</summary>
          <p className="mt-3">
            {t("ابعت POST للعنوان ده، ومعاه السر من الإعدادات في الهيدر ", "Send a POST to this address with the secret from Settings in the header ")}
            <code dir="ltr">x-webhook-secret</code>.
          </p>
          <code dir="ltr" className="mt-2 block break-all rounded-field bg-soft p-3 text-left font-mono text-xs text-ink">{endpoint}</code>
          <CopyButton text={endpoint} label={t("نسخ العنوان", "Copy address")} />
        </details>
      </Panel>

      <Panel>
        <h2 className="text-xl">{t("سجل الرسائل", "Message log")}</h2>
        {data.smsLogs.length === 0 && <p className="mt-4 text-muted">{t("لسه مفيش رسائل.", "No messages yet.")}</p>}
        <ul className="mt-3 divide-y divide-line">
          {data.smsLogs.map((log) => (
            <li key={log.id} className="py-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <bdi className="font-bold">{log.sender}</bdi>
                <span className="text-subtle">{when(log.createdAt)}</span>
                <span className="ms-auto"><Badge tone={TONES[log.status]}>{names[log.status] ?? log.status}</Badge></span>
              </div>
              <p dir="auto" className="mt-1.5 break-words text-muted">{log.rawMessage}</p>
              <p className="mt-1.5 font-bold">
                {log.parsedAmountEgp !== null && <bdi className="font-latin">{money(log.parsedAmountEgp)} EGP. </bdi>}
                {log.notes && <span dir="auto" className="font-semibold text-subtle">{localize(log.notes, lang)}</span>}
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

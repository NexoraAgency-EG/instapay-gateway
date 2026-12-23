"use client";

import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/components/LangProvider";
import { Badge, Button, ButtonLink, CopyButton, Field, Form, Modal, Notice, Panel } from "@/components/ui";
import type { Overview, TabProps } from "./types";

type ApiKey = Overview["apiKeys"][number];

export function DevelopersTab({ data, send, ask, notify, reload }: TabProps) {
  const { t, when } = useLang();
  const [newKey, setNewKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApiKey | null>(null);

  const create = async (form: FormData, element: HTMLFormElement) => {
    const created = await send<{ rawKey: string }>("/api/admin/api-keys", "POST", {
      name: form.get("name"),
      webhookUrl: form.get("webhookUrl") || undefined,
    });
    if (!created) return;
    element.reset();
    setNewKey(created.rawKey);
    await reload();
  };

  const toggle = async (key: ApiKey) => {
    if (key.isActive) {
      const yes = await ask({
        title: t(`توقف مفتاح ${key.name}؟`, `Disable ${key.name}?`),
        text: t("أي موقع بيستخدمه مش هيقدر يعمل مدفوعات لحد ما تشغّله تاني.", "Sites using it cannot create payments until you enable it again."),
        confirm: t("أوقف المفتاح", "Disable key"),
        danger: true,
      });
      if (!yes) return;
    }
    if (await send("/api/admin/api-keys", "PATCH", { id: key.id, isActive: !key.isActive })) await reload();
  };

  const saveWebhook = async (form: FormData) => {
    if (!editing) return;
    if (!(await send("/api/admin/api-keys", "PATCH", { id: editing.id, webhookUrl: form.get("webhookUrl") || null }))) return;
    setEditing(null);
    notify(t("عنوان الـWebhook اتحفظ", "Webhook address saved"));
    await reload();
  };

  const test = async (key: ApiKey) => {
    const res = await send<{ delivered: boolean; statusCode: number | null }>(`/api/admin/api-keys/${key.id}/test`, "POST");
    if (!res) return;
    const code = res.statusCode ? `HTTP ${res.statusCode}` : t("مفيش رد", "no answer");
    notify(res.delivered ? t("موقعك استلم الإشعار", "Your site received the webhook") : t(`موقعك مستلمش الإشعار (${code})`, `Your site did not accept the webhook (${code})`));
  };

  const resend = async (id: string) => {
    const res = await send<{ delivered: boolean }>(`/api/admin/webhooks/${id}/resend`, "POST");
    if (res) notify(res.delivered ? t("الإشعار وصل", "Webhook delivered") : t("الموقع مردش صح. هنحاول تاني.", "The site did not accept it. We will retry."));
    await reload();
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel className="lg:col-span-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="me-auto text-xl">{t("مفاتيح الـAPI", "API keys")}</h2>
          {data.account.woocommercePluginUrl && (
            <ButtonLink size="sm" variant="secondary" href={data.account.woocommercePluginUrl}>{t("نزّل إضافة ووكومرس", "Download WooCommerce plugin")}</ButtonLink>
          )}
          <ButtonLink size="sm" variant="secondary" href="/docs/api">{t("شرح الـAPI", "API docs")}</ButtonLink>
        </div>
        <Form onSubmit={create} className="mt-5 grid items-end gap-4 md:grid-cols-[1fr_1.6fr_auto]">
          <Field required name="name" label={t("اسم المفتاح", "Key name")} placeholder={t("متجري", "My store")} maxLength={100} />
          <Field ltr name="webhookUrl" type="url" label={t("عنوان الـWebhook (اختياري)", "Webhook address (optional)")} placeholder="https://shop.example/instapay" maxLength={500} />
          <Button type="submit">{t("اعمل مفتاح", "Create key")}</Button>
        </Form>
        <ul className="mt-6 divide-y divide-line">
          {data.apiKeys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center gap-x-2 gap-y-2 py-4 text-sm text-muted">
              <div className="me-auto min-w-0">
                <p className="text-base font-bold text-ink">
                  <bdi>{key.name}</bdi> {!key.isActive && <Badge tone="bad">{t("موقوف", "Disabled")}</Badge>}
                </p>
                <p dir="ltr" className="break-all font-mono text-xs rtl:text-right">{key.keyPrefix}… {key.webhookUrl}</p>
                <p>{key.lastUsedAt ? t(`آخر استخدام ${when(key.lastUsedAt)}`, `Last used ${when(key.lastUsedAt)}`) : t("لسه متستخدمش", "Never used")}</p>
              </div>
              <CopyButton text={key.webhookSecret} label={t("نسخ سر التوقيع", "Copy signing secret")} />
              <Button size="sm" variant="quiet" onClick={() => setEditing(key)}>{t("عنوان الـWebhook", "Webhook address")}</Button>
              {key.webhookUrl && <Button size="sm" variant="quiet" onClick={() => test(key)}>{t("جرّبه", "Test it")}</Button>}
              <Button size="sm" variant="secondary" onClick={() => toggle(key)}>{key.isActive ? t("أوقفه", "Disable") : t("شغّله", "Enable")}</Button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel className="lg:col-span-2">
        <h2 className="text-xl">{t("الإشعارات المبعوتة لموقعك", "Webhooks sent to your site")}</h2>
        {data.webhooks.length === 0 && (
          <p className="mt-3 text-muted">
            {t("لسه مفيش. ", "None yet. ")}
            <Link href="/docs/webhooks" className="font-bold text-brand hover:underline">{t("إزاي تستقبلها", "How to receive them")}</Link>
          </p>
        )}
        <ul className="mt-3 divide-y divide-line">
          {data.webhooks.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <div className="me-auto min-w-0">
                <p dir="ltr" className="font-mono font-bold rtl:text-right">{w.event}</p>
                <p dir="ltr" className="break-all text-xs text-subtle rtl:text-right">{w.targetUrl}</p>
                <p className="text-subtle">
                  {when(w.createdAt)}
                  {!w.delivered && w.nextAttemptAt && t(`، المحاولة الجاية ${when(w.nextAttemptAt)}`, `, next try ${when(w.nextAttemptAt)}`)}
                </p>
              </div>
              <Badge tone={w.delivered ? "good" : w.attempts === 0 ? "neutral" : "bad"}>
                {w.delivered ? t("وصل", "Delivered") : w.attempts === 0 ? t("في الطريق", "Queued") : w.statusCode ? `HTTP ${w.statusCode}` : t("مفيش رد", "No answer")}
              </Badge>
              <Button size="sm" variant="secondary" onClick={() => resend(w.id)}>{t("ابعته تاني", "Resend")}</Button>
            </li>
          ))}
        </ul>
      </Panel>

      {newKey && (
        <Modal title={t("المفتاح الجديد", "Your new key")} onClose={() => setNewKey(null)}>
          <Notice tone="warn">{t("انسخه دلوقتي. مش هيظهر تاني.", "Copy it now. It is not shown again.")}</Notice>
          <code dir="ltr" className="my-4 block select-all break-all rounded-field bg-soft p-4 text-left font-mono text-sm">{newKey}</code>
          <CopyButton text={newKey} label={t("نسخ المفتاح", "Copy key")} className="bg-cta w-full !min-h-12 text-white" />
        </Modal>
      )}
      {editing && (
        <Modal title={t("عنوان الـWebhook", "Webhook address")} onClose={() => setEditing(null)}>
          <Form onSubmit={saveWebhook} className="space-y-5">
            <Field ltr name="webhookUrl" type="url" label={editing.name} defaultValue={editing.webhookUrl ?? ""} placeholder="https://" maxLength={500} hint={t("سيبه فاضي عشان توقف الإشعارات.", "Leave empty to stop webhooks.")} />
            <Button type="submit">{t("احفظ العنوان", "Save address")}</Button>
          </Form>
        </Modal>
      )}
    </div>
  );
}

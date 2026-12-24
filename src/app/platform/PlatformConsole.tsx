"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { NexoraLogo } from "@/components/BrandLogos";
import { LangSwitch, useLang } from "@/components/LangProvider";
import { Badge, Button, CopyButton, Field, Form, Modal, Notice, Panel, Toast, buttonClass, fieldClass, useConfirm, type Tone } from "@/components/ui";
import { api, localize } from "@/lib/client";

interface MerchantRow {
  id: string;
  name: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  contactName: string | null;
  phone: string | null;
  about: string | null;
  createdAt: string;
  email: string | null;
  ipaAddress: string;
  apiKeys: number;
  phones: number;
  phonesOnline: number;
  paidCount: number;
  paidEgp: number;
}

type Credentials = { email: string | null; password: string | null };

const TONES: Record<MerchantRow["status"], Tone> = { PENDING: "warn", ACTIVE: "good", SUSPENDED: "bad" };

const whatsapp = (phone: string) =>
  `https://wa.me/${phone.replace(/\D/g, "").replace(/^00/, "").replace(/^0(?=1\d{9}$)/, "20")}`;

export function PlatformConsole() {
  const { lang, t, money, when } = useLang();
  const [merchants, setMerchants] = useState<MerchantRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const clearToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    const res = await api<{ merchants: MerchantRow[] }>("/api/platform/merchants");
    if (res.ok) setMerchants(res.data.merchants);
    else if (res.status === 401) window.location.assign("/dashboard");
    setFailed(!res.ok);
  }, []);
  useEffect(() => void load(), [load]);

  const send = async <T,>(path: string, method: string, body?: unknown) => {
    const res = await api<T>(path, { method, body });
    if (res.ok) return res.data;
    setToast(localize(res.error, lang));
    return null;
  };

  const act = async (m: MerchantRow, action: "approve" | "suspend" | "reset-password") => {
    const result = await send<Partial<Credentials>>(`/api/platform/merchants/${m.id}`, "PATCH", { action });
    if (result?.password) setCredentials({ email: result.email ?? null, password: result.password });
    if (result) await load();
  };

  const suspend = async (m: MerchantRow) => {
    const yes = await ask({
      title: t(`توقف ${m.name}؟`, `Suspend ${m.name}?`),
      text: t("صفحات الدفع والمفاتيح والموبايلات بتاعته هتقف لحد ما تشغّله تاني.", "Its payment pages, API keys and phones stop until you activate it again."),
      confirm: t("أوقف الحساب", "Suspend account"),
      danger: true,
    });
    if (yes) await act(m, "suspend");
  };

  const resetPassword = async (m: MerchantRow) => {
    const yes = await ask({
      title: t(`كلمة سر جديدة لـ${m.name}؟`, `New password for ${m.name}?`),
      text: t("كلمة السر القديمة هتقف في الحال.", "The old password stops working at once."),
      confirm: t("اعمل كلمة سر", "Make password"),
    });
    if (yes) await act(m, "reset-password");
  };

  const decline = async (m: MerchantRow) => {
    const yes = await ask({
      title: t(`ترفض طلب ${m.name}؟`, `Decline ${m.name}?`),
      text: t("الطلب وبياناته هيتمسحوا.", "The request and its details are deleted."),
      confirm: t("ارفض الطلب", "Decline request"),
      danger: true,
    });
    if (yes && (await send(`/api/platform/merchants/${m.id}`, "DELETE"))) await load();
  };

  const create = async (form: FormData, element: HTMLFormElement) => {
    const result = await send<Credentials>("/api/platform/merchants", "POST", Object.fromEntries(form));
    if (!result) return;
    element.reset();
    if (result.password) setCredentials(result);
    else setToast(t("التاجر اتضاف", "Merchant added"));
    await load();
  };

  const names = {
    PENDING: t("مستني موافقتك", "Waiting for approval"),
    ACTIVE: t("شغال", "Active"),
    SUSPENDED: t("موقوف", "Suspended"),
  };
  const signupUrl = typeof window === "undefined" ? "" : `${window.location.origin}/signup`;
  const query = search.trim().toLowerCase();
  const shown = (merchants ?? [])
    .filter((m) => [m.name, m.email, m.phone, m.contactName].some((v) => v?.toLowerCase().includes(query)))
    .sort((a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"));

  return (
    <div className="mx-auto w-[min(75rem,calc(100%-1.5rem))] pb-16">
      <header className="sticky top-3 z-40 mt-3 flex items-center gap-1 rounded-full bg-white/90 p-2 ps-5 shadow-panel ring-1 ring-ink/5 backdrop-blur-md">
        <span className="me-auto flex"><NexoraLogo /></span>
        <LangSwitch />
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            await api("/api/admin/logout", { method: "POST" });
            window.location.assign("/dashboard");
          }}
        >
          <LogOut aria-hidden className="h-4 w-4" />
          {t("خروج", "Sign out")}
        </Button>
      </header>

      <main className="mt-8 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 px-2">
          <h1 className="text-3xl">{t("التجار", "Merchants")}</h1>
          {merchants && (
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
              {[
                [t("إجمالي المؤكد (جنيه)", "Total confirmed (EGP)"), money(merchants.reduce((sum, m) => sum + m.paidEgp, 0))],
                [t("شغالين", "Active"), merchants.filter((m) => m.status === "ACTIVE").length],
                [t("مستنيين موافقتك", "Waiting for approval"), merchants.filter((m) => m.status === "PENDING").length],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="font-latin text-2xl font-extrabold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {failed && <Notice tone="bad">{t("مقدرناش نحمّل التجار. حدّث الصفحة.", "Could not load merchants. Refresh the page.")}</Notice>}

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl">{t("ضيف تاجر", "Add a merchant")}</h2>
            <CopyButton text={signupUrl} label={t("نسخ رابط طلب حساب", "Copy sign-up link")} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {t("ضيفه بنفسك، أو ابعتله الرابط يسجّل وأنت توافق.", "Add them yourself, or send the link so they apply and you approve.")}
          </p>
          <Form onSubmit={create} className="mt-5 grid items-end gap-4 md:grid-cols-[1fr_1fr_auto]">
            <Field required name="name" label={t("اسم النشاط", "Business name")} maxLength={100} />
            <Field ltr name="email" type="email" label={t("إيميل الدخول (سيبه فاضي لو أنت اللي هتديره)", "Login email (empty if you manage it)")} maxLength={200} />
            <Button type="submit">{t("ضيف التاجر", "Add merchant")}</Button>
          </Form>
        </Panel>

        <Panel>
          <input
            type="search"
            aria-label={t("بحث في التجار", "Search merchants")}
            placeholder={t("بحث بالاسم أو الإيميل أو الموبايل", "Search by name, email or phone")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${fieldClass} sm:max-w-sm`}
          />
          {merchants && shown.length === 0 && (
            <p className="py-10 text-center text-muted">{query ? t("مفيش تاجر بالاسم ده.", "No merchant matches.") : t("لسه مفيش تجار.", "No merchants yet.")}</p>
          )}
          <ul className="mt-3 divide-y divide-line">
            {shown.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div className="min-w-0 text-sm text-muted">
                  <p className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
                    <bdi>{m.name}</bdi> <Badge tone={TONES[m.status]}>{names[m.status]}</Badge>
                  </p>
                  <p className="break-words">
                    {[m.contactName, m.email ?? t("أنت اللي بتديره", "Managed by you"), m.phone].filter(Boolean).map((v, i) => (
                      <span key={i}>{i > 0 && t("، ", ", ")}<bdi>{v}</bdi></span>
                    ))}
                  </p>
                  {m.about && <p dir="auto" className="mt-1 max-w-xl whitespace-pre-line text-ink">{m.about}</p>}
                  {m.status === "PENDING" ? (
                    <p>{t("طلب في ", "Asked on ")}{when(m.createdAt)}</p>
                  ) : (
                    <p>
                      {t(`${m.paidCount} عملية مدفوعة بقيمة ${money(m.paidEgp)} جنيه`, `${m.paidCount} paid, ${money(m.paidEgp)} EGP`)}
                      {t("، ", ", ")}
                      {m.ipaAddress ? <bdi>{m.ipaAddress}</bdi> : <span className="font-bold text-warn">{t("من غير عنوان InstaPay", "no InstaPay address")}</span>}
                      {t("، ", ", ")}
                      {m.phones > 0 ? t(`${m.phonesOnline} من ${m.phones} موبايل متصل`, `${m.phonesOnline} of ${m.phones} phones online`) : t("من غير موبايل", "no phone")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {m.phone && (
                    <a href={whatsapp(m.phone)} target="_blank" rel="noreferrer" className={buttonClass({ size: "sm", variant: "secondary" })}>{t("واتساب", "WhatsApp")}</a>
                  )}
                  {m.status === "PENDING" ? (
                    <>
                      <Button size="sm" variant="danger" onClick={() => decline(m)}>{t("ارفض", "Decline")}</Button>
                      <Button size="sm" onClick={() => act(m, "approve")}>{t("وافق", "Approve")}</Button>
                    </>
                  ) : (
                    <>
                      {m.email && <Button size="sm" variant="secondary" onClick={() => resetPassword(m)}>{t("كلمة سر جديدة", "New password")}</Button>}
                      {m.status === "ACTIVE" ? (
                        <Button size="sm" variant="secondary" onClick={() => suspend(m)}>{t("أوقفه", "Suspend")}</Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => act(m, "approve")}>{t("شغّله", "Activate")}</Button>
                      )}
                      <Button
                        size="sm"
                        onClick={async () => {
                          if (await send("/api/platform/open", "POST", { merchantId: m.id })) window.location.assign("/dashboard");
                        }}
                      >
                        {t("افتح لوحته", "Open dashboard")}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </main>

      {credentials && (
        <Modal title={t("بيانات الدخول", "Login details")} onClose={() => setCredentials(null)}>
          <Notice tone="warn">{t("ابعتها للتاجر دلوقتي. كلمة السر مش هتظهر تاني.", "Send this to the merchant now. The password is not shown again.")}</Notice>
          <code dir="ltr" className="my-4 block select-all whitespace-pre-wrap break-all rounded-field bg-soft p-4 text-left font-mono text-sm">
            {credentials.email}{"\n"}{credentials.password}
          </code>
          <CopyButton text={`${credentials.email}\n${credentials.password}`} label={t("نسخ البيانات", "Copy details")} className="bg-cta w-full !min-h-12 text-white" />
        </Modal>
      )}
      {dialog}
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}

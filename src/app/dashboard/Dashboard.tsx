"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut, Plus } from "lucide-react";
import { NexoraLogo } from "@/components/BrandLogos";
import { LangSwitch, useLang } from "@/components/LangProvider";
import { Button, ButtonLink, CopyButton, Field, Form, Modal, Notice, Toast, useConfirm } from "@/components/ui";
import { api, localize, whatsappShare } from "@/lib/client";
import { ConnectTab } from "./ConnectTab";
import { DevelopersTab } from "./DevelopersTab";
import { LoginForm } from "./LoginForm";
import { MessagesTab } from "./MessagesTab";
import { PaymentsTab } from "./PaymentsTab";
import { SettingsTab } from "./SettingsTab";
import { SetupSteps } from "./SetupSteps";
import type { Overview, TabProps } from "./types";

const REFRESH_MS = 15_000;
const TABS = ["payments", "connect", "messages", "developers", "settings"] as const;
type Tab = (typeof TABS)[number];

export function Dashboard({ hosted }: { hosted: boolean }) {
  const { lang, t, money } = useLang();
  const [view, setView] = useState<"loading" | "login" | "offline" | "ready">("loading");
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("payments");
  const [filter, setFilter] = useState({ status: "", q: "" });
  const [toast, setToast] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ checkoutUrl: string; payableAmount: number } | null>(null);
  const { ask, dialog } = useConfirm();
  const request = useRef(0);
  const tabs = useRef<HTMLElement>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const reload = useCallback(async () => {
    const mine = ++request.current;
    const res = await api<Overview>(`/api/admin/overview?${new URLSearchParams(filter)}`);
    if (mine !== request.current) return;
    if (res.ok) {
      setData(res.data);
      setView("ready");
    } else if (res.status === 401) setView("login");
    else if (res.status === 409) window.location.assign("/platform");
    else setView((v) => (v === "loading" ? "offline" : v));
  }, [filter]);

  useEffect(() => void reload(), [reload]);
  useEffect(() => {
    if (view === "login") return;
    const timer = setInterval(() => void (!document.hidden && reload()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [view, reload]);
  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1) as Tab;
      if (TABS.includes(hash)) setTab(hash);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const ready = data !== null;
  useEffect(() => {
    const nav = tabs.current;
    const active = nav?.querySelector("[aria-current]")?.getBoundingClientRect();
    if (!nav || !active) return;
    const frame = nav.getBoundingClientRect();
    nav.scrollBy({ left: active.left + active.width / 2 - frame.left - frame.width / 2 });
  }, [tab, ready]);

  const send: TabProps["send"] = useCallback(
    async <T,>(path: string, method: string, body?: unknown) => {
      const res = await api<T>(path, { method, body });
      if (res.ok) return res.data;
      if (res.status === 401) setView("login");
      setToast(localize(res.error, lang));
      return null;
    },
    [lang]
  );

  if (view === "login") return <LoginForm hosted={hosted} onSignedIn={reload} />;
  if (!data) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        {view === "offline" ? (
          <Notice tone="bad">{t("مفيش اتصال بالبوابة. حدّث الصفحة.", "Cannot reach the gateway. Refresh the page.")}</Notice>
        ) : (
          <p role="status" className="font-bold text-muted">{t("بنفتح لوحة التحكم", "Opening the dashboard")}</p>
        )}
      </main>
    );
  }

  const { account, settings, stats, devices } = data;
  const props: TabProps = { data, reload, notify: setToast, send, ask };
  const names: Record<Tab, string> = {
    payments: t("المدفوعات", "Payments"),
    connect: t("الموبايل والأزرار", "Phone and buttons"),
    messages: t("رسائل البنك", "Bank messages"),
    developers: t("الـAPI والإشعارات", "API and webhooks"),
    settings: t("الإعدادات", "Settings"),
  };

  const startLink = () => {
    if (settings.ipaAddress) return setCreating(true);
    window.location.hash = "settings";
    setToast(t("اكتب عنوان InstaPay بتاعك الأول.", "Add your InstaPay address first."));
  };

  const createLink = async (form: FormData) => {
    const result = await send<{ checkoutUrl: string; payableAmount: number }>("/api/admin/sessions", "POST", {
      title: form.get("title"),
      amount: Number(form.get("amount")),
      orderRef: form.get("orderRef") || undefined,
      customerName: form.get("customerName") || undefined,
      isPaymentLink: true,
    });
    if (!result) return;
    setCreating(false);
    setCreated(result);
    await reload();
  };

  return (
    <div className="mx-auto w-[min(75rem,calc(100%-1.5rem))] pb-16">
      {account.hosted && account.role === "operator" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-card bg-brand-tint px-5 py-2 text-sm font-bold text-brand-deep">
          <span>{t("بتشتغل باسم ", "Working as ")}<bdi>{settings.merchantName}</bdi></span>
          <Button
            size="sm"
            variant="quiet"
            onClick={async () => {
              if (await send("/api/platform/open", "POST", {})) window.location.assign("/platform");
            }}
          >
            {t("كل التجار", "All merchants")}
          </Button>
        </div>
      )}

      <header className="sticky top-3 z-40 mt-3 flex items-center gap-1 rounded-full bg-white/90 p-2 ps-5 shadow-panel ring-1 ring-ink/5 backdrop-blur-md">
        <Link href="/" className="me-auto flex" aria-label={t("الرئيسية", "Home")}><NexoraLogo textClassName="max-sm:hidden" /></Link>
        <Link href="/docs" className="hidden rounded-full px-3 py-2 text-sm font-bold text-muted hover:bg-soft sm:block">{t("الشرح", "Docs")}</Link>
        <LangSwitch />
        <button
          type="button"
          aria-label={t("خروج", "Sign out")}
          title={t("خروج", "Sign out")}
          onClick={async () => {
            await api("/api/admin/logout", { method: "POST" });
            setData(null);
            setView("login");
          }}
          className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-soft"
        >
          <LogOut aria-hidden className="h-4 w-4" />
        </button>
        <Button size="sm" onClick={startLink}>
          <Plus aria-hidden className="h-4 w-4" />
          {t("رابط دفع", "Payment link")}
        </Button>
      </header>

      <main className="mt-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 px-2">
          <div>
            <h1 dir="auto" className="text-3xl">{settings.merchantName}</h1>
            <p dir="ltr" className="font-latin text-muted rtl:text-right">{settings.ipaAddress}</p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {[
              [t("إجمالي المؤكد (جنيه)", "Total confirmed (EGP)"), money(stats.totalVolumeEgp)],
              [t("اتدفع", "Paid"), stats.paidCount],
              [t("مستني التحويل", "Awaiting transfer"), stats.pendingCount],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="font-latin text-2xl font-extrabold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {(!settings.ipaAddress || stats.paidCount === 0) && tab === "payments" && (
          <SetupSteps data={data} onCreateLink={startLink} />
        )}
        {!settings.ipaAddress && !["payments", "settings"].includes(tab) && (
          <Notice tone="warn">
            {t("ضيف عنوان InstaPay بتاعك الأول عشان العملاء يعرفوا يحوّلوا فين. ", "Add your InstaPay address first so customers know where to pay. ")}
            <a href="#settings" className="underline">{t("افتح الإعدادات", "Open settings")}</a>
          </Notice>
        )}
        {devices.some((d) => !d.online || d.problem) && (
          <Notice tone="bad">
            {t("موبايل التأكيد محتاج مراجعة، والمدفوعات ممكن متتأكدش لوحدها. ", "The confirmation phone needs attention, so payments may not confirm by themselves. ")}
            <a href="#connect" className="underline">{t("شوف المشكلة", "See the problem")}</a>
          </Notice>
        )}
        {stats.underReviewCount > 0 && !(tab === "payments" && filter.status === "UNDER_REVIEW") && (
          <Notice tone="warn">
            {t(`${stats.underReviewCount} عملية مستنية موافقتك. `, `${stats.underReviewCount} waiting for your approval. `)}
            <a href="#payments" onClick={() => setFilter({ status: "UNDER_REVIEW", q: "" })} className="underline">{t("راجعها", "Review")}</a>
          </Notice>
        )}

        <nav ref={tabs} aria-label={t("أقسام لوحة التحكم", "Dashboard sections")} className="flex gap-1 overflow-x-auto [scrollbar-width:none] border-b border-line">
          {TABS.map((id) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={tab === id ? "page" : undefined}
              className={`shrink-0 border-b-3 px-4 py-3 text-[0.95rem] font-bold transition ${
                tab === id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {names[id]}
            </a>
          ))}
        </nav>

        {tab === "payments" && <PaymentsTab {...props} filter={filter} setFilter={setFilter} />}
        {tab === "connect" && <ConnectTab {...props} />}
        {tab === "messages" && <MessagesTab {...props} />}
        {tab === "developers" && <DevelopersTab {...props} />}
        {tab === "settings" && <SettingsTab {...props} />}
      </main>
      <footer className="mt-8 flex flex-wrap gap-x-6 gap-y-2 px-2 text-sm text-subtle">
        <Link href="/docs" className="hover:text-ink hover:underline">{t("الشرح", "Docs")}</Link>
        <Link href="/docs/troubleshooting" className="hover:text-ink hover:underline">{t("حل المشاكل", "Troubleshooting")}</Link>
      </footer>

      {creating && (
        <Modal title={t("رابط دفع جديد", "New payment link")} onClose={() => setCreating(false)}>
          <Form onSubmit={createLink} className="space-y-4">
            <Field required autoFocus name="title" label={t("بتبيع إيه؟", "What is it for?")} maxLength={200} />
            <Field required ltr name="amount" type="number" min={0.01} max={1000000} step="0.01" label={t("المبلغ (جنيه)", "Amount (EGP)")} />
            <Field name="orderRef" label={t("رقم الأوردر (اختياري)", "Order number (optional)")} maxLength={100} />
            <Field name="customerName" label={t("اسم العميل (اختياري)", "Customer name (optional)")} maxLength={100} />
            <Button type="submit" size="lg" className="w-full">{t("اعمل الرابط", "Create link")}</Button>
          </Form>
        </Modal>
      )}
      {created && (
        <Modal title={t("الرابط جاهز", "Your link is ready")} onClose={() => setCreated(null)}>
          <p className="text-muted">
            {t(`العميل هيحوّل ${money(created.payableAmount)} جنيه بالظبط.`, `The customer will transfer exactly ${money(created.payableAmount)} EGP.`)}
          </p>
          <code dir="ltr" className="my-4 block select-all break-all rounded-field bg-soft p-4 text-left font-mono text-sm">{created.checkoutUrl}</code>
          <CopyButton text={created.checkoutUrl} label={t("نسخ الرابط", "Copy link")} className="bg-cta w-full !min-h-12 text-white" />
          <ButtonLink href={whatsappShare(created.checkoutUrl)} variant="secondary" className="mt-3 w-full" target="_blank" rel="noopener noreferrer">
            {t("ابعته على واتساب", "Send on WhatsApp")}
          </ButtonLink>
        </Modal>
      )}
      {dialog}
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}

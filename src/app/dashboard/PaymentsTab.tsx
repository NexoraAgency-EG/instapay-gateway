"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/components/LangProvider";
import { Badge, Button, CopyButton, Modal, Panel, fieldClass, type Tone } from "@/components/ui";
import { localize } from "@/lib/client";
import type { Payment, TabProps } from "./types";

const TONES: Record<string, Tone> = {
  PAID: "good",
  UNDER_REVIEW: "warn",
  PENDING: "brand",
  REJECTED: "bad",
};

interface Props extends TabProps {
  filter: { status: string; q: string };
  setFilter: (filter: { status: string; q: string }) => void;
}

export function PaymentsTab({ data, send, ask, notify, reload, filter, setFilter }: Props) {
  const { lang, t, money, when } = useLang();
  const [receipt, setReceipt] = useState<string | null>(null);

  const names: Record<string, string> = {
    "": t("الكل", "All"),
    UNDER_REVIEW: t("مستني موافقتك", "Needs review"),
    PENDING: t("مستني التحويل", "Awaiting transfer"),
    PAID: t("اتدفع", "Paid"),
    EXPIRED: t("وقته خلص", "Expired"),
    REJECTED: t("مرفوض", "Rejected"),
    CANCELLED: t("ملغي", "Cancelled"),
  };
  const methods: Record<string, string> = {
    SMS_AUTO: t("رسالة البنك", "Bank message"),
    APP_AUTO: t("إشعار تطبيق البنك", "Bank app notification"),
    RECEIPT_OCR: t("قراءة الإيصال", "Receipt reading"),
    TELEGRAM: "Telegram",
    ADMIN_MANUAL: t("موافقة يدوية", "Manual approval"),
  };

  const decide = async (p: Payment, action: "approve" | "reject") => {
    const amount = `${money(p.payableEgp)} ${t("جنيه", "EGP")}`;
    const yes = await ask(
      action === "approve"
        ? {
            title: t(`${amount} وصلت حسابك؟`, `Did ${amount} arrive?`),
            text: t(
              "راجع تطبيق البنك الأول. بعد التأكيد المتجر هيتبلّغ، والعملية مش بترجع.",
              "Check your bank app first. The store is notified and this cannot be undone."
            ),
            confirm: t("أيوه، أكّد الدفع", "Yes, confirm payment"),
          }
        : {
            title: t("ترفض التحويل ده؟", "Reject this transfer?"),
            text: t(
              "العميل هيعرف إن التحويل مش موجود، ويقدر يبعت بياناته تاني.",
              "The customer is told that the transfer was not found and can send the details again."
            ),
            confirm: t("ارفض التحويل", "Reject transfer"),
            danger: true,
          }
    );
    if (!yes) return;
    if (await send(`/api/admin/sessions/${p.id}/action`, "POST", { action })) {
      notify(action === "approve" ? t("الدفع اتأكد", "Payment confirmed") : t("التحويل اترفض", "Transfer rejected"));
    }
    await reload();
  };

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="me-auto text-xl">{t("المدفوعات", "Payments")}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFilter({ ...filter, q: String(new FormData(e.currentTarget).get("q") ?? "") });
          }}
        >
          <input
            name="q"
            type="search"
            defaultValue={filter.q}
            aria-label={t("بحث في المدفوعات", "Search payments")}
            placeholder={t("أوردر أو عميل أو رقم عملية", "Order, customer or reference")}
            onChange={(e) => e.target.value === "" && filter.q && setFilter({ ...filter, q: "" })}
            className={`${fieldClass} sm:w-72`}
          />
        </form>
      </div>
      <div className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto [scrollbar-width:none] p-1">
        {Object.entries(names).map(([status, name]) => (
          <button
            key={status}
            type="button"
            aria-pressed={filter.status === status}
            onClick={() => setFilter({ ...filter, status })}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold transition ${
              filter.status === status ? "bg-ink text-white" : "bg-soft text-muted hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      {data.sessions.length === 0 ? (
        <p className="py-14 text-center text-muted">
          {filter.q || filter.status
            ? t("مفيش مدفوعات بالشكل ده.", "No payments match.")
            : t("لسه مفيش مدفوعات. اعمل رابط دفع وابعته لعميل.", "No payments yet. Create a payment link and send it to a customer.")}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {data.sessions.map((p) => (
            <li key={p.id} className="grid gap-x-6 gap-y-3 py-5 lg:grid-cols-[9.5rem_1fr_auto] lg:items-center">
              <div className="flex items-center justify-between gap-3 lg:block">
                <p dir="ltr" className="font-latin text-xl font-extrabold tabular-nums rtl:text-right">{money(p.payableEgp)}</p>
                <Badge tone={TONES[p.status]}>{names[p.status] ?? p.status}</Badge>
              </div>
              <div className="min-w-0 text-sm text-muted">
                <p dir="auto" className="break-words text-base font-bold text-ink">
                  {p.title}
                  {p.orderRef && <span className="font-semibold text-subtle"> ({p.orderRef})</span>}
                </p>
                <p className="break-words">
                  {[p.customerName, p.customerPhone, when(p.createdAt)].filter(Boolean).map((part, i) => (
                    <span key={i}>{i > 0 && t("، ", ", ")}<bdi>{part}</bdi></span>
                  ))}
                </p>
                {(p.transactionRef || p.senderIpa) && (
                  <p className="break-all">
                    {p.transactionRef && <>{t("رقم العملية", "Reference")}: <bdi className="font-mono text-xs">{p.transactionRef}</bdi> </>}
                    {p.senderIpa && <>{t("من", "From")} <bdi className="font-mono text-xs">{p.senderIpa}</bdi></>}
                  </p>
                )}
                {p.status === "PAID" && p.verificationMethod && (
                  <p>{t("اتأكد من: ", "Confirmed by: ")}{methods[p.verificationMethod] ?? p.verificationMethod}</p>
                )}
                {p.status === "UNDER_REVIEW" && p.reviewNote && (
                  <p dir="auto" className="font-bold text-warn">{localize(p.reviewNote, lang)}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {p.receiptImageName && (
                  <Button size="sm" variant="secondary" onClick={() => setReceipt(p.receiptImageName)}>
                    {t("الإيصال", "Receipt")}
                  </Button>
                )}
                {(p.status === "PENDING" || p.status === "UNDER_REVIEW") && (
                  <>
                    <Button size="sm" onClick={() => decide(p, "approve")}>{t("أكّد", "Approve")}</Button>
                    <Button size="sm" variant="danger" onClick={() => decide(p, "reject")}>{t("ارفض", "Reject")}</Button>
                  </>
                )}
                <CopyButton iconOnly text={`${data.account.gatewayUrl}/pay/${p.id}`} label={t("نسخ رابط الدفع", "Copy payment link")} />
                <a
                  href={`/pay/${p.id}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("افتح صفحة الدفع", "Open payment page")}
                  title={t("افتح صفحة الدفع", "Open payment page")}
                  className="grid h-10 w-10 place-items-center rounded-full text-brand hover:bg-brand-tint"
                >
                  <ExternalLink aria-hidden className="h-4 w-4" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.sessions.length === 100 && (
        <p className="border-t border-line pt-4 text-sm text-subtle">
          {t("دي آخر 100 عملية. استخدم البحث عشان توصل للأقدم.", "These are the latest 100. Search to find older ones.")}
        </p>
      )}
      {receipt && (
        <Modal title={t("إيصال العميل", "Customer receipt")} onClose={() => setReceipt(null)}>
          <img src={`/api/admin/receipts/${receipt}`} alt={t("صورة الإيصال", "Receipt image")} className="mx-auto max-h-[65vh] rounded-field" />
          <p className="mt-4 text-sm text-muted">
            {t("الصورة ممكن تتزوّر. أكّد بعد ما تلاقي المبلغ في حسابك.", "Images can be faked. Confirm only after you see the money in your account.")}
          </p>
        </Modal>
      )}
    </Panel>
  );
}

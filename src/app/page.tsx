import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Code2,
  ExternalLink,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Webhook,
  Zap,
} from "lucide-react";
import { InstaPayLogo, NexoraLogo } from "@/components/BrandLogos";

export default function HomePage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
      {/* Subtle fintech background glows */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[920px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-violet-700/25 via-fuchsia-600/15 to-orange-500/15 blur-3xl" />

      <header className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5">
        <div className="flex items-center gap-4">
          <InstaPayLogo variant="dark" className="h-9" />
          <span className="hidden text-slate-600 sm:inline">×</span>
          <a
            href="https://nexora-portal.com/"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5 ring-1 ring-white/10 transition hover:bg-white/10 sm:inline-flex"
          >
            <span className="text-[11px] font-medium text-slate-400">Built by</span>
            <NexoraLogo variant="dark" className="h-5" />
          </a>
        </div>

        <nav className="flex items-center gap-3">
          <Link
            href="/pay/cs_demo_pending_01"
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            Live Checkout Demo
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110"
          >
            Merchant Dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </nav>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-6 pb-20 pt-14">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white/5 px-4 py-1.5 text-xs font-medium text-violet-200 ring-1 ring-white/15 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-orange-400" />
            <span>Developed by Nexora Agency</span>
            <span className="text-slate-500">•</span>
            <span className="text-emerald-300">Open Source (Personal Use Only)</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">
            Accept{" "}
            <span className="bg-gradient-to-r from-violet-400 via-orange-300 to-emerald-300 bg-clip-text text-transparent">
              InstaPay
            </span>{" "}
            Directly, Without External Gateways
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-300">
            Self-hosted InstaPay checkout with direct app deep-linking (
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-sm text-orange-300">
              ipn.eg
            </code>
            ), dynamic QR codes, REST API, HMAC-signed webhooks, and automatic Bank SMS / OCR /
            Telegram verification.
          </p>
          <p className="mt-3 text-base leading-relaxed text-violet-200/90" dir="rtl">
            بوابة دفع احترافية لـ InstaPay من تطوير{" "}
            <strong className="text-white">Nexora</strong> — العميل يفتح تطبيق InstaPay بضغطة واحدة
            أو يمسح الـ QR، ويتأكد الدفع تلقائياً عبر رسائل البنك أو الإيصال أو Telegram.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/pay/cs_demo_pending_01"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-slate-950 shadow-xl transition hover:bg-slate-100"
            >
              Try Checkout Experience
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-6 py-3.5 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/15"
            >
              Open Admin &amp; SMS Simulator
            </Link>
          </div>
        </div>

        {/* Visual Flow Strip */}
        <div className="mt-14 grid gap-3 rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Create Checkout Session",
              desc: "Call POST /api/v1/sessions or create a quick link with your ipn.eg payment URL & IPA.",
            },
            {
              step: "02",
              title: "Customer Pays via InstaPay App",
              desc: "One tap opens the InstaPay app or scans QR with unique piasters (.01–.99 EGP).",
            },
            {
              step: "03",
              title: "Auto-Verified & Webhook Fired",
              desc: "Bank SMS forwarder, OCR, or 1-click Telegram confirms payment and notifies your app.",
            },
          ].map((flow) => (
            <div key={flow.step} className="rounded-2xl bg-slate-900/70 p-5 ring-1 ring-white/10">
              <span className="font-mono text-xs font-bold text-orange-400">STEP {flow.step}</span>
              <h3 className="mt-1.5 text-sm font-bold text-white">{flow.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{flow.desc}</p>
            </div>
          ))}
        </div>

        {/* Feature Grid */}
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Zap,
              title: "Direct InstaPay App Launch",
              desc: "Supports global and per-order ipn.eg links so customers tap once to open InstaPay directly on mobile.",
            },
            {
              icon: Smartphone,
              title: "Bank SMS Auto-Matching",
              desc: "Parses Arabic & English bank SMS notifications with unique micro-piasters to prevent collisions.",
            },
            {
              icon: ShieldCheck,
              title: "Receipt Upload & Vision OCR",
              desc: "Customers can upload screenshots; optional OpenAI or Gemini Vision extracts amount and reference.",
            },
            {
              icon: BellRing,
              title: "1-Click Telegram Approvals",
              desc: "Instant Telegram notifications with Approve/Reject inline buttons straight to your chat.",
            },
            {
              icon: Code2,
              title: "Stripe-Style REST API",
              desc: "Clean JSON endpoints for Laravel, Node.js, Python, or any custom storefront.",
            },
            {
              icon: Webhook,
              title: "HMAC-SHA256 Webhooks",
              desc: "Signed X-InstaPay-Signature callbacks with full delivery logs and manual retry.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur transition hover:border-violet-400/40 hover:bg-white/[0.07]"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/25 to-orange-500/20 text-violet-300 ring-1 ring-white/10">
                <item.icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-white">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Non-Commercial Personal Open Source vs Nexora SaaS Banner */}
        <div className="mt-14 rounded-3xl border border-amber-400/25 bg-gradient-to-r from-amber-500/10 via-violet-500/10 to-slate-900 p-7">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                Source-Available • Personal &amp; Non-Commercial License
              </div>
              <h2 className="text-xl font-bold text-white">
                Free for Personal Use — Hosted SaaS &amp; Commercial Licensing by Nexora
              </h2>
              <p className="max-w-2xl text-sm text-slate-300" dir="rtl">
                هذا المشروع مفتوح المصدر ومجاني{" "}
                <strong className="text-white">للاستخدام الشخصي والفردي فقط</strong> (PolyForm
                Noncommercial 1.0.0). يُحظر استخدامه تجارياً أو إعادة بيعه كخدمة SaaS بدون ترخيص
                تجاري من شركة <strong className="text-white">Nexora</strong>.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <a
                href="https://nexora-portal.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
              >
                Nexora Commercial / SaaS
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://github.com/NexoraAgency-EG/instapay-gateway"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-5 py-3 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/15"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                GitHub Repository
              </a>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-6 text-center text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-2">
            <span>Developed by</span>
            <a
              href="https://nexora-portal.com/"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-white hover:underline"
            >
              Nexora Agency
            </a>
          </div>
          <span>PolyForm Noncommercial 1.0.0 — Personal Use Only</span>
        </div>
      </footer>
    </div>
  );
}

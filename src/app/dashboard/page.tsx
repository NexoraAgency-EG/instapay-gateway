"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  KeyRound,
  LogOut,
  MessageSquareText,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Webhook,
  X,
  XCircle,
} from "lucide-react";
import { InstaPayLogo, NexoraLogo } from "@/components/BrandLogos";
import { ConnectTab, type ConnectData } from "./ConnectTab";

interface OverviewData extends ConnectData {
  stats: {
    totalVolumeEgp: number;
    paidCount: number;
    underReviewCount: number;
    pendingCount: number;
  };
  settings: {
    merchantName: string;
    ipaAddress: string;
    instapayLink: string | null;
    brandColor: string;
    verificationMode: string;
    autoApproveOnSmsMatch: boolean;
    autoApproveOnOcrMatch: boolean;
    enableUniqueCents: boolean;
    sessionExpiryMinutes: number;
    smsWebhookSecret: string;
    allowedSmsSenders: string;
    maxAutoApprovePiasters: number | null;
    telegramChatId: string | null;
    telegramBotTokenMasked: string;
    ocrProvider: string;
    ocrApiKeyMasked: string;
  };
  sessions: Array<{
    id: string;
    orderRef: string | null;
    title: string;
    amountEgp: number;
    payableEgp: number;
    uniqueSuffixPiasters: number;
    status: string;
    verificationMethod: string | null;
    customerName: string | null;
    senderIpa: string | null;
    transactionRef: string | null;
    receiptImageName: string | null;
    reviewNote: string | null;
    createdAt: string;
    paidAt: string | null;
  }>;
  smsLogs: Array<{
    id: string;
    sender: string;
    rawMessage: string;
    parsedAmountEgp: number | null;
    parsedRef: string | null;
    parsedSenderIpa: string | null;
    matchedSessionId: string | null;
    status: string;
    notes: string | null;
    createdAt: string;
  }>;
  webhooks: Array<{
    id: string;
    sessionId: string;
    event: string;
    targetUrl: string;
    statusCode: number | null;
    delivered: boolean;
    responseBody: string | null;
    createdAt: string;
  }>;
  apiKeys: Array<{
    id: string;
    name: string;
    keyPrefix: string;
    webhookUrl: string | null;
    webhookSecret: string;
    isActive: boolean;
    lastUsedAt: string | null;
  }>;
}

type TabKey = "sessions" | "connect" | "sms" | "developers" | "settings";

export default function DashboardPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginUser, setLoginUser] = useState("admin");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [data, setData] = useState<OverviewData | null>(null);
  const [tab, setTab] = useState<TabKey>("sessions");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [toast, setToast] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);

  // Create session form
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAmount, setNewAmount] = useState("250");
  const [newOrderRef, setNewOrderRef] = useState("");
  const [newCustomer, setNewCustomer] = useState("");
  const [newInstapayLink, setNewInstapayLink] = useState("");

  // SMS simulator
  const [simSender, setSimSender] = useState("CIB-EG");
  const [simMessage, setSimMessage] = useState(
    "تم إضافة مبلغ 450.17 جم إلى حسابك عبر انستاباي InstaPay من ahmed@instapay رقم مرجعي IPN992837465"
  );
  const [simResult, setSimResult] = useState<string | null>(null);

  // API key creation
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyWebhook, setNewKeyWebhook] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<OverviewData["settings"] | null>(null);
  const [telegramTokenInput, setTelegramTokenInput] = useState("");
  const [ocrKeyInput, setOcrKeyInput] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        setAuthChecked(true);
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as OverviewData;
      setData(json);
      setSettingsForm(json.settings);
      setTelegramTokenInput(json.settings.telegramBotTokenMasked || "");
      setOcrKeyInput(json.settings.ocrApiKeyMasked || "");
      setAuthenticated(true);
      setAuthChecked(true);
    } catch {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: loginUser, password: loginPass }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setLoginError(json.error || "Invalid username or password");
      return;
    }
    await loadOverview();
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setData(null);
  };

  const handleSessionAction = async (id: string, action: "approve" | "reject") => {
    const res = await fetch(`/api/admin/sessions/${id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      notify(action === "approve" ? "Payment approved & webhook sent" : "Payment rejected");
      await loadOverview();
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        amount: Number.parseFloat(newAmount),
        instapayLink: newInstapayLink || undefined,
        orderRef: newOrderRef || undefined,
        customerName: newCustomer || undefined,
        isPaymentLink: true,
      }),
    });
    if (res.ok) {
      setShowCreateModal(false);
      setNewTitle("");
      setNewInstapayLink("");
      setNewOrderRef("");
      setNewCustomer("");
      notify("Payment link created");
      await loadOverview();
    }
  };

  const handleSimulateSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSimResult(null);
    const res = await fetch("/api/webhooks/sms", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": data.settings.smsWebhookSecret,
      },
      body: JSON.stringify({
        sender: simSender,
        message: simMessage,
        isSimulation: true,
      }),
    });
    const json = await res.json();
    setSimResult(JSON.stringify(json, null, 2));
    await loadOverview();
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName, webhookUrl: newKeyWebhook || undefined }),
    });
    if (res.ok) {
      const json = (await res.json()) as { rawKey: string };
      setRevealedKey(json.rawKey);
      setNewKeyName("");
      setNewKeyWebhook("");
      notify("API key generated");
      await loadOverview();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settingsForm,
        telegramBotToken: telegramTokenInput,
        ocrApiKey: ocrKeyInput,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      telegramWarning?: string | null;
    };
    if (res.ok) {
      notify(json.telegramWarning ? `Saved. ${json.telegramWarning}` : "Gateway settings saved");
      await loadOverview();
    } else {
      notify(json.error || "Could not save settings");
    }
  };

  const handleResendWebhook = async (id: string) => {
    const res = await fetch(`/api/admin/webhooks/${id}/resend`, { method: "POST" });
    if (res.ok) {
      notify("Webhook resent");
      await loadOverview();
    }
  };

  const copyText = async (txt: string) => {
    await navigator.clipboard.writeText(txt);
    notify("Copied to clipboard");
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Checking session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 p-6">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600 text-white">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Merchant Dashboard</h1>
              <p className="text-xs text-slate-500">InstaPay Open Gateway</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Username</label>
              <input
                type="text"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
              <input
                type="password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="ADMIN_PASSWORD from .env"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
              />
            </div>
            {loginError && (
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {loginError}
              </div>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500"
            >
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const filteredSessions =
    statusFilter === "ALL"
      ? data.sessions
      : data.sessions.filter((s) => s.status === statusFilter);

  return (
    <div className="min-h-screen bg-slate-50">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <InstaPayLogo variant="light" />
            </Link>
            <div className="hidden h-7 w-px bg-slate-200 sm:block" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold text-slate-900">
                  {data.settings.merchantName}
                </h1>
                <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                  {data.settings.verificationMode}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono text-[#5B2D82]">{data.settings.ipaAddress}</span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  by <NexoraLogo variant="light" />
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-violet-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New Payment Link
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Confirmed Volume",
              value: `${data.stats.totalVolumeEgp.toFixed(2)} EGP`,
              icon: Sparkles,
              color: "text-emerald-600 bg-emerald-50",
            },
            {
              label: "Paid Sessions",
              value: String(data.stats.paidCount),
              icon: CheckCircle2,
              color: "text-violet-600 bg-violet-50",
            },
            {
              label: "Needs Review",
              value: String(data.stats.underReviewCount),
              icon: ShieldCheck,
              color: "text-amber-600 bg-amber-50",
            },
            {
              label: "Awaiting Transfer",
              value: String(data.stats.pendingCount),
              icon: Activity,
              color: "text-sky-600 bg-sky-50",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="flex items-center justify-between rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{stat.value}</p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.color}`}>
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          ))}
        </div>

        {data.devices.some((d) => !d.online || d.problem) && (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 ring-1 ring-amber-200"
          >
            A connected phone needs attention, so payments may not be confirmed automatically. See
            Phone &amp; Buttons.
          </p>
        )}

        {/* Navigation Tabs */}
        <div className="mt-7 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { id: "sessions", label: "Payments & Approvals", icon: Activity },
              { id: "connect", label: "Phone & Buttons", icon: Smartphone },
              { id: "sms", label: "SMS Auto-Match & Simulator", icon: MessageSquareText },
              { id: "developers", label: "API Keys & Webhooks", icon: Code2 },
              { id: "settings", label: "Gateway Settings", icon: Settings },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: SESSIONS */}
        {tab === "sessions" && (
          <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">Recent Payment Sessions</h2>
              <div className="flex flex-wrap gap-1.5">
                {["ALL", "UNDER_REVIEW", "PENDING", "PAID", "EXPIRED", "REJECTED"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      statusFilter === st
                        ? "bg-violet-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-3 font-semibold">Session / Order</th>
                    <th className="pb-3 font-semibold">Title</th>
                    <th className="pb-3 font-semibold">Payable</th>
                    <th className="pb-3 font-semibold">Transfer Info</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-3">
                        <div className="font-mono font-semibold text-slate-900">{s.id}</div>
                        {s.orderRef && <div className="text-slate-500">{s.orderRef}</div>}
                      </td>
                      <td className="py-3.5 pr-3">
                        <div className="font-medium text-slate-900">{s.title}</div>
                        {s.customerName && <div className="text-slate-500">{s.customerName}</div>}
                      </td>
                      <td className="py-3.5 pr-3 font-mono font-bold text-slate-900">
                        {s.payableEgp.toFixed(2)} EGP
                      </td>
                      <td className="py-3.5 pr-3 text-slate-600">
                        {s.transactionRef && (
                          <div className="font-mono">Ref: {s.transactionRef}</div>
                        )}
                        {s.senderIpa && <div className="font-mono">{s.senderIpa}</div>}
                        {s.receiptImageName && (
                          <button
                            type="button"
                            onClick={() =>
                              setReceiptPreview(`/api/admin/receipts/${s.receiptImageName}`)
                            }
                            className="mt-1 inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline"
                          >
                            <Eye className="h-3 w-3" />
                            View Receipt
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        <StatusBadge status={s.status} />
                        {s.verificationMethod && (
                          <div className="mt-1 text-[10px] text-slate-500">
                            via {s.verificationMethod}
                          </div>
                        )}
                        {s.status === "UNDER_REVIEW" && s.reviewNote && (
                          <div className="mt-1 max-w-52 text-[11px] text-amber-700">
                            {s.reviewNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/pay/${s.id}`}
                            target="_blank"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Open Checkout Page"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => copyText(`${window.location.origin}/pay/${s.id}`)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Copy Checkout URL"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {(s.status === "PENDING" || s.status === "UNDER_REVIEW") && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSessionAction(s.id, "approve")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSessionAction(s.id, "reject")}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: SMS SIMULATOR & LOGS */}
        {tab === "connect" && (
          <ConnectTab
            devices={data.devices}
            balances={data.balances}
            payButtons={data.payButtons}
            notify={notify}
            reload={loadOverview}
            copyText={copyText}
          />
        )}

        {tab === "sms" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-5">
              <h2 className="text-sm font-bold text-slate-900">
                Bank SMS / Notification Webhook Simulator
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Point your Android SMS Forwarder / MacroDroid app to{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-violet-700">
                  POST /api/webhooks/sms
                </code>{" "}
                with header{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                  x-webhook-secret
                </code>
                .
              </p>

              <form onSubmit={handleSimulateSms} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    SMS Sender ID
                  </label>
                  <input
                    type="text"
                    value={simSender}
                    onChange={(e) => setSimSender(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Incoming Bank / InstaPay Message
                  </label>
                  <textarea
                    rows={4}
                    value={simMessage}
                    onChange={(e) => setSimMessage(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSimMessage(
                        "Your account has been credited with EGP 450.17 via InstaPay from omar@instapay. Ref: IPN882910384"
                      )
                    }
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                  >
                    English Sample (450.17)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSimMessage(
                        "تم إضافة مبلغ 450.17 جم لحسابك تحويل لحظي انستاباي رقم مرجعي 5510293847"
                      )
                    }
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                  >
                    Arabic Sample (450.17)
                  </button>
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-xs font-bold text-white hover:bg-violet-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send Test Bank SMS
                </button>
              </form>

              {simResult && (
                <pre className="mt-4 max-h-56 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-emerald-300">
                  {simResult}
                </pre>
              )}
            </div>

            <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-7">
              <h2 className="mb-4 text-sm font-bold text-slate-900">Incoming SMS &amp; Match Logs</h2>
              <div className="space-y-3">
                {data.smsLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No SMS logs yet. Try the simulator!</p>
                ) : (
                  data.smsLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-800">{log.sender}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            log.status === "MATCHED"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-700">{log.rawMessage}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span>
                          Parsed Amount:{" "}
                          <strong>
                            {log.parsedAmountEgp !== null ? `${log.parsedAmountEgp} EGP` : "—"}
                          </strong>
                        </span>
                        {log.parsedRef && <span>Ref: {log.parsedRef}</span>}
                        {log.matchedSessionId && (
                          <span className="font-mono text-violet-700">
                            Matched: {log.matchedSessionId}
                          </span>
                        )}
                      </div>
                      {log.notes && <p className="mt-1.5 text-[11px] text-slate-500">{log.notes}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DEVELOPERS & WEBHOOKS */}
        {tab === "developers" && (
          <div className="mt-6 space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <KeyRound className="h-4 w-4 text-violet-600" />
                  Create Merchant API Key
                </h2>
                <form onSubmit={handleCreateApiKey} className="mt-4 space-y-3">
                  <input
                    type="text"
                    required
                    placeholder="Key label (e.g. Production Store)"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="url"
                    placeholder="Webhook URL (https://yoursite.com/api/instapay-webhook)"
                    value={newKeyWebhook}
                    onChange={(e) => setNewKeyWebhook(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Generate API Key
                  </button>
                </form>

                {revealedKey && (
                  <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 ring-1 ring-emerald-200">
                    <div className="font-bold">Copy your API Key now (shown once):</div>
                    <div className="mt-1 flex items-center justify-between gap-2 font-mono">
                      <span className="truncate">{revealedKey}</span>
                      <button
                        type="button"
                        onClick={() => copyText(revealedKey)}
                        className="rounded bg-emerald-700 px-2 py-1 text-white"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-5 space-y-2.5">
                  {data.apiKeys.map((k) => (
                    <div
                      key={k.id}
                      className="rounded-xl border border-slate-200 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>{k.name}</span>
                        <span className="font-mono text-violet-700">{k.keyPrefix}...</span>
                      </div>
                      <div className="mt-1 text-slate-500">
                        Webhook: {k.webhookUrl || "Not configured"}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-400">
                        Secret: {k.webhookSecret}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-7">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Webhook className="h-4 w-4 text-violet-600" />
                  Quick Integration Example
                </h2>
                <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
{`curl -X POST http://localhost:3000/api/v1/sessions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 350,
    "title": "Order #1050",
    "orderRef": "ORD-1050",
    "successUrl": "https://yourstore.com/thanks"
  }'`}
                </pre>

                <h3 className="mt-6 mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Recent Outbound Webhook Deliveries
                </h3>
                <div className="space-y-2">
                  {data.webhooks.length === 0 ? (
                    <p className="text-xs text-slate-500">No webhook deliveries recorded yet.</p>
                  ) : (
                    data.webhooks.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-slate-900">{w.event}</span>
                          <span className="mx-2 text-slate-400">•</span>
                          <span className="text-slate-600">{w.targetUrl}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              w.delivered
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            HTTP {w.statusCode ?? "ERR"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleResendWebhook(w.id)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                          >
                            Resend
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {tab === "settings" && settingsForm && (
          <form
            onSubmit={handleSaveSettings}
            className="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Merchant &amp; Verification Configuration
            </h2>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Merchant Display Name
                </label>
                <input
                  type="text"
                  value={settingsForm.merchantName}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, merchantName: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  InstaPay Address (IPA)
                </label>
                <input
                  type="text"
                  value={settingsForm.ipaAddress}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, ipaAddress: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Optional InstaPay Share Link (ipn.eg/S/...)
                </label>
                <input
                  type="url"
                  value={settingsForm.instapayLink || ""}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, instapayLink: e.target.value })
                  }
                  placeholder="https://ipn.eg/S/yourname/instapay/..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Verification Mode
                </label>
                <select
                  value={settingsForm.verificationMode}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, verificationMode: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                >
                  <option value="HYBRID">Hybrid (SMS Auto-Match + Receipt + Telegram/Admin)</option>
                  <option value="SMS_WEBHOOK">Bank SMS Webhook Primary</option>
                  <option value="RECEIPT_APPROVAL">Receipt Upload + OCR / Manual Review</option>
                  <option value="TELEGRAM_ONLY">Telegram 1-Click Approval</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  SMS Webhook Secret
                </label>
                <input
                  type="text"
                  value={settingsForm.smsWebhookSecret}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, smsWebhookSecret: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="allowed-sms-senders"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Allowed Bank SMS Senders
                </label>
                <input
                  id="allowed-sms-senders"
                  type="text"
                  value={settingsForm.allowedSmsSenders}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, allowedSmsSenders: e.target.value })
                  }
                  placeholder="CIB-EG, BanK-AlAhly"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
                <p
                  className={`mt-1 text-[11px] ${
                    settingsForm.allowedSmsSenders.trim() ? "text-slate-500" : "text-amber-700"
                  }`}
                >
                  {settingsForm.allowedSmsSenders.trim()
                    ? "Names exactly as they appear on your phone, separated by commas."
                    : "Empty: every SMS match waits for your approval."}
                </p>
              </div>

              <div>
                <label
                  htmlFor="max-auto-approve"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Auto-Approve Up To (EGP)
                </label>
                <input
                  id="max-auto-approve"
                  type="number"
                  min={0}
                  step="any"
                  value={
                    settingsForm.maxAutoApprovePiasters === null
                      ? ""
                      : settingsForm.maxAutoApprovePiasters / 100
                  }
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      maxAutoApprovePiasters:
                        e.target.value === "" ? null : Math.round(Number(e.target.value) * 100),
                    })
                  }
                  placeholder="No limit"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
                <p
                  className={`mt-1 text-[11px] ${
                    settingsForm.maxAutoApprovePiasters === null ? "text-amber-700" : "text-slate-500"
                  }`}
                >
                  {settingsForm.maxAutoApprovePiasters === null
                    ? "No limit: a fake bank SMS could confirm an order of any amount."
                    : "Larger payments wait for your approval."}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Session Expiry (Minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={settingsForm.sessionExpiryMinutes}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      sessionExpiryMinutes: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Telegram Bot Token (Optional)
                </label>
                <input
                  type="text"
                  value={telegramTokenInput}
                  onChange={(e) => setTelegramTokenInput(e.target.value)}
                  placeholder="123456:ABC-DEF..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Telegram Chat ID (Optional)
                </label>
                <input
                  type="text"
                  value={settingsForm.telegramChatId || ""}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, telegramChatId: e.target.value })
                  }
                  placeholder="-100123456789"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Receipt OCR Provider (Optional)
                </label>
                <select
                  value={settingsForm.ocrProvider}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, ocrProvider: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                >
                  <option value="NONE">Disabled (Manual / SMS Only)</option>
                  <option value="OPENAI_VISION">OpenAI Vision (gpt-4o-mini)</option>
                  <option value="GEMINI_VISION">Google Gemini Vision (gemini-2.0-flash)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  OCR Provider API Key
                </label>
                <input
                  type="text"
                  value={ocrKeyInput}
                  onChange={(e) => setOcrKeyInput(e.target.value)}
                  placeholder="sk-... or AIza..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {[
                {
                  key: "enableUniqueCents" as const,
                  label: "Unique Cents (.01–.99 EGP)",
                  desc: "Prevents collisions between same-amount orders",
                },
                {
                  key: "autoApproveOnSmsMatch" as const,
                  label: "Auto-Approve on SMS Match",
                  desc: "Mark PAID when an allowed bank SMS arrives, up to the limit",
                },
                {
                  key: "autoApproveOnOcrMatch" as const,
                  label: "Auto-Approve on OCR Match",
                  desc: "Auto-confirm when AI Vision matches amount",
                },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm[toggle.key])}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, [toggle.key]: e.target.checked })
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-violet-600"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">{toggle.label}</div>
                    <div className="text-[11px] text-slate-500">{toggle.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-violet-600 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-violet-500"
              >
                Save Gateway Settings
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Create Payment Link Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create Quick Payment Link</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateSession} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Item / Service Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <input
                type="number"
                required
                step="0.01"
                min="1"
                placeholder="Amount (EGP)"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <input
                type="url"
                placeholder="InstaPay Link (optional, e.g. https://ipn.eg/S/...)"
                value={newInstapayLink}
                onChange={(e) => setNewInstapayLink(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Order Ref (optional, e.g. INV-501)"
                value={newOrderRef}
                onChange={(e) => setNewOrderRef(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Customer Name (optional)"
                value={newCustomer}
                onChange={(e) => setNewCustomer(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-bold text-white hover:bg-violet-500"
              >
                Create Link
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {receiptPreview && (
        <div
          onClick={() => setReceiptPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
        >
          <div className="max-h-[90vh] max-w-lg overflow-auto rounded-2xl bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Customer Receipt Screenshot</span>
              <button type="button" onClick={() => setReceiptPreview(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <img src={receiptPreview} alt="Receipt" className="rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PAID: "bg-emerald-100 text-emerald-800",
    UNDER_REVIEW: "bg-amber-100 text-amber-800",
    PENDING: "bg-sky-100 text-sky-800",
    REJECTED: "bg-rose-100 text-rose-800",
    EXPIRED: "bg-slate-200 text-slate-600",
    CANCELLED: "bg-slate-200 text-slate-600",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
        styles[status] || "bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

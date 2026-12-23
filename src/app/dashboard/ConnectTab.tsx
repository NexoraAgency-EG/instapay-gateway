"use client";

import { useEffect, useState } from "react";
import { Copy, Link2, Smartphone, Unplug, Wallet } from "lucide-react";

export interface ConnectData {
  devices: Array<{
    id: string;
    name: string;
    online: boolean;
    lastSeenAt: string;
    batteryPercent: number | null;
    queuedMessages: number;
    problem: string | null;
    smsSenders: string;
    appPackages: string;
  }>;
  balances: Array<{ sender: string; balancePiasters: number; updatedAt: string }>;
  payButtons: Array<{ id: string; title: string; amountEgp: number; isActive: boolean }>;
}

interface Props extends ConnectData {
  notify: (message: string) => void;
  reload: () => Promise<void>;
  copyText: (text: string) => Promise<void>;
}

interface Pairing {
  url: string;
  qrDataUrl: string;
  expiresAt: string;
  warning: string | null;
}

const card = "rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200";
const input = "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm";
const primary =
  "rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-violet-500";
const label = "mb-1 block text-xs font-semibold text-slate-700";

export function ConnectTab({ devices, balances, payButtons, notify, reload, copyText }: Props) {
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [devicesBefore, setDevicesBefore] = useState(0);
  const [balanceSender, setBalanceSender] = useState("");
  const [balance, setBalance] = useState("");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => setOrigin(window.location.origin), []);

  const send = async (url: string, method: string, body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) notify(json.error || "Something went wrong. Try again.");
    return res.ok ? json : null;
  };

  // While the QR is open, watch for the phone so the dialog can close itself.
  useEffect(() => {
    if (!pairing) return;
    if (devices.length > devicesBefore) {
      setPairing(null);
      notify("Phone connected");
      return;
    }
    const timer = setInterval(() => {
      if (new Date(pairing.expiresAt) < new Date()) setPairing(null);
      else void reload();
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairing, devices.length, devicesBefore]);

  const startPairing = async () => {
    const result = (await send("/api/admin/devices/pairing", "POST")) as Pairing | null;
    if (!result) return;
    setDevicesBefore(devices.length);
    setPairing(result);
  };

  const disconnect = async (id: string, name: string) => {
    if (!window.confirm(`Disconnect ${name}? It will stop confirming payments.`)) return;
    if (await send(`/api/admin/devices/${id}`, "DELETE")) await reload();
  };

  const saveBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await send("/api/admin/balances", "POST", {
      sender: balanceSender,
      balancePiasters: Math.round(Number(balance) * 100),
    });
    if (!saved) return;
    setBalance("");
    notify("Balance saved");
    await reload();
  };

  const createButton = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await send("/api/admin/buttons", "POST", { title, amount: Number(amount) }))) return;
    setTitle("");
    setAmount("");
    notify("Payment button created");
    await reload();
  };

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Smartphone className="h-4 w-4 text-violet-600" />
            Phones
          </h2>
          <button type="button" onClick={startPairing} className={primary}>
            Connect a Phone
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          The Android app on the phone that receives your bank messages.
        </p>

        {pairing && (
          <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50 p-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pairing.qrDataUrl} alt="Pairing QR code" className="mx-auto h-48 w-48" />
            <p className="mt-2 text-xs text-slate-700">
              Install the app, then scan this with the phone&apos;s camera. Works once, for 10 minutes.
            </p>
            {pairing.warning && (
              <p className="mt-2 text-xs font-semibold text-amber-700">{pairing.warning}</p>
            )}
            <button
              type="button"
              onClick={() => copyText(pairing.url)}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline"
            >
              <Copy className="h-3 w-3" /> Copy link instead
            </button>
          </div>
        )}

        <ul className="mt-4 space-y-3">
          {devices.length === 0 && (
            <li className="text-xs text-slate-500">No phone connected yet.</li>
          )}
          {devices.map((d) => (
            <li key={d.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{d.name}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    d.online ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {d.online ? "ONLINE" : "OFFLINE"}
                </span>
              </div>
              <p className="mt-1 text-slate-500">
                Last seen {new Date(d.lastSeenAt).toLocaleString()}
                {d.batteryPercent !== null && `, battery ${d.batteryPercent}%`}
                {d.queuedMessages > 0 && `, ${d.queuedMessages} waiting to send`}
              </p>
              <p className="mt-1 break-words text-slate-600">
                Banks: {[d.smsSenders, d.appPackages].filter(Boolean).join(", ") || "none chosen yet"}
              </p>
              {d.problem && <p className="mt-1 font-semibold text-amber-700">{d.problem}</p>}
              <button
                type="button"
                onClick={() => disconnect(d.id, d.name)}
                className="mt-2 inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
              >
                <Unplug className="h-3 w-3" /> Disconnect
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Wallet className="h-4 w-4 text-violet-600" />
          Balance Check
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          If your bank&apos;s SMS shows the balance, enter the balance you see in the bank app now.
          Messages that continue it are confirmed at any amount, because a fake one cannot know it.
          If the numbers stop matching, payments go back to your auto-approve limit until you enter
          the balance again.
        </p>
        <form onSubmit={saveBalance} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor="balance-sender" className={label}>Bank SMS name</label>
            <input id="balance-sender" required value={balanceSender} placeholder="CIB-EG"
              onChange={(e) => setBalanceSender(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="balance-amount" className={label}>Balance (EGP)</label>
            <input id="balance-amount" required type="number" min={0} step="0.01" value={balance}
              onChange={(e) => setBalance(e.target.value)} className={input} />
          </div>
          <button type="submit" className={`self-end ${primary}`}>Save</button>
        </form>
        <ul className="mt-4 space-y-2">
          {balances.map((b) => (
            <li key={b.sender} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-800">{b.sender}</span>
              <span className="font-mono text-slate-700">{(b.balancePiasters / 100).toFixed(2)} EGP</span>
              <button
                type="button"
                className="font-semibold text-rose-700 hover:underline"
                onClick={async () => {
                  const body = { sender: b.sender, balancePiasters: null };
                  if (await send("/api/admin/balances", "POST", body)) await reload();
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${card} lg:col-span-2`}>
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Link2 className="h-4 w-4 text-violet-600" />
          Payment Buttons &amp; Reusable Links
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          One fixed-price link for many customers. Paste the code in any website, or send the link on
          WhatsApp.
        </p>
        <form onSubmit={createButton} className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <div>
            <label htmlFor="button-title" className={label}>Product or service</label>
            <input id="button-title" required maxLength={120} value={title}
              onChange={(e) => setTitle(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="button-amount" className={label}>Price (EGP)</label>
            <input id="button-amount" required type="number" min={1} step="0.01" value={amount}
              onChange={(e) => setAmount(e.target.value)} className={input} />
          </div>
          <button type="submit" className={`self-end ${primary}`}>Create Button</button>
        </form>
        <ul className="mt-4 space-y-3">
          {payButtons.map((b) => {
            const link = `${origin}/buy/${b.id}`;
            const code = `<script src="${origin}/button.js" data-button="${b.id}" async></script>`;
            return (
              <li key={b.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {b.title} <span className="font-mono">({b.amountEgp.toFixed(2)} EGP)</span>
                  </span>
                  <span className="flex gap-3 font-semibold">
                    {b.isActive && (
                      <>
                        <button type="button" onClick={() => copyText(link)} className="text-violet-700 hover:underline">Copy link</button>
                        <button type="button" onClick={() => copyText(code)} className="text-violet-700 hover:underline">Copy code</button>
                      </>
                    )}
                    <button
                      type="button"
                      className="text-slate-600 hover:underline"
                      onClick={async () => {
                        const body = { id: b.id, isActive: !b.isActive };
                        if (await send("/api/admin/buttons", "PATCH", body)) await reload();
                      }}
                    >
                      {b.isActive ? "Turn off" : "Turn on"}
                    </button>
                  </span>
                </div>
                {b.isActive && (
                  <code className="mt-2 block break-all rounded-lg bg-slate-100 p-2 text-[11px] text-slate-700">{code}</code>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

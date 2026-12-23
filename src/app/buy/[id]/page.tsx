"use client";

import { use, useEffect, useState } from "react";
import { InstaPayLogo } from "@/components/BrandLogos";

interface ButtonInfo {
  title: string;
  amount: number;
  merchantName: string;
}

/** Reusable link: every visitor who continues gets an order of their own. */
export default function BuyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [info, setInfo] = useState<ButtonInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/buttons/${id}`)
      .then(async (res) => {
        if (res.ok) setInfo(await res.json());
        else setError("الرابط ده مش متاح. اطلب رابط جديد من التاجر.");
      })
      .catch(() => setError("مفيش اتصال. حدّث الصفحة وجرّب تاني."));
  }, [id]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/buttons/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone }),
      });
      if (res.ok) {
        window.location.assign((await res.json()).checkoutPath);
        return;
      }
      setError(
        res.status === 429
          ? "محاولات كتير. استنى دقيقة وجرّب تاني."
          : "مقدرناش نبدأ الدفع. جرّب تاني."
      );
    } catch {
      setError("مفيش اتصال. جرّب تاني.");
    }
    setBusy(false);
  };

  const field =
    "w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20";

  return (
    <main
      dir="rtl"
      lang="ar"
      className="flex min-h-screen items-center justify-center bg-slate-50 p-5"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <InstaPayLogo variant="light" />
        {info && (
          <form onSubmit={start} className="mt-5">
            <p className="text-sm text-slate-500">{info.merchantName}</p>
            <h1 className="mt-1 text-lg font-bold text-slate-900">{info.title}</h1>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              {info.amount.toLocaleString("ar-EG", { minimumFractionDigits: 2 })} جنيه
            </p>
            <div className="mt-5 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                الاسم
                <input
                  required
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`mt-1 ${field}`}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                رقم الموبايل
                <input
                  required
                  dir="ltr"
                  type="tel"
                  autoComplete="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={`mt-1 text-right ${field}`}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="mt-5 w-full rounded-xl bg-violet-600 py-3 text-sm font-bold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {busy ? "لحظة واحدة..." : "كمّل للدفع"}
            </button>
          </form>
        )}
        {!info && !error && <p className="mt-5 text-sm text-slate-500">بنجهّز الطلب...</p>}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}

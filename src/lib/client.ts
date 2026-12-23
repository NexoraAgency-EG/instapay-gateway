import type { Lang } from "./lang";

const ARABIC: Record<string, string> = {
  "Something went wrong. Try again.": "حصلت مشكلة. جرّب تاني.",
  "Too many requests. Wait a minute.": "طلبات كتير. استنى دقيقة وجرّب تاني.",
  "Too many attempts. Wait a few minutes.": "محاولات كتير. استنى كام دقيقة وجرّب تاني.",
  "Too many attempts. Try again later.": "محاولات كتير. جرّب بعد شوية.",
  "No connection. Try again.": "مفيش اتصال. جرّب تاني.",
  "Wrong email or password": "الإيميل أو كلمة السر غلط.",
  "Your request is still waiting for approval": "طلبك لسه مستني موافقة نكسورا.",
  "This account is suspended. Contact Nexora.": "الحساب موقوف. تواصل مع نكسورا.",
  "Current password is wrong": "كلمة السر الحالية غلط.",
  "Password must be at least 10 characters": "كلمة السر لازم تكون 10 حروف أو أكتر.",
  "Password is too long": "كلمة السر طويلة زيادة.",
  "InstaPay address must look like name@instapay": "عنوان InstaPay لازم يكون زي name@instapay",
  "InstaPay link must start with https:// or ipn.eg/": "رابط InstaPay لازم يبدأ بـ https:// أو ipn.eg/",
  "InstaPay link is not valid": "رابط InstaPay مش صحيح.",
  "Telegram bot token is not valid": "توكن بوت Telegram مش صحيح.",
  "Set your InstaPay address in Gateway Settings before creating payments":
    "ضيف عنوان InstaPay بتاعك من الإعدادات الأول.",
  "Return addresses must start with https://": "رابط الرجوع لازم يبدأ بـ https://",
  "Webhook URL is not a valid address": "عنوان الـWebhook مش صحيح.",
  "Webhook URL must start with https://": "عنوان الـWebhook لازم يبدأ بـ https://",
  "Webhook URL must be a public address": "عنوان الـWebhook لازم يكون عنوان عام على الإنترنت.",
  "Payment is already confirmed and cannot be rejected": "العملية دي اتأكدت خلاص ومينفعش تترفض.",
  "This payment link is closed": "رابط الدفع ده اتقفل.",
  "Receipt image must be under 5MB": "صورة الإيصال لازم تكون أقل من 5 ميجا.",
  "Only PNG, JPG, or WEBP receipts are allowed": "ارفع صورة PNG أو JPG أو WEBP.",
  "Please provide a transaction reference, sender IPA, or receipt screenshot":
    "اكتب رقم العملية أو عنوانك أو ارفع صورة الإيصال.",
  "This email already has an account": "الإيميل ده ليه حساب بالفعل.",
  "Email is not valid": "الإيميل مش صحيح.",
  "Only a waiting request can be declined": "مينفعش ترفض غير طلب لسه مستني.",
  "Telegram buttons need APP_URL to be a public https:// address.":
    "أزرار Telegram محتاجة APP_URL يكون عنوان https:// عام.",
  "Add a webhook address to this key first": "ضيف عنوان Webhook للمفتاح ده الأول.",
  "Amount must be between 1 and 1,000,000 EGP": "المبلغ لازم يكون من 1 لـ1,000,000 جنيه.",
  "Auto-approve limit is not a valid amount": "حد التأكيد التلقائي مش مبلغ صحيح.",
  "Balance is not a valid amount": "الرصيد مش مبلغ صحيح.",
  "SMS webhook secret must be private and at least 16 characters":
    "سر رسائل البنك لازم يكون خاص بيك و16 حرف أو أكتر.",
  "The phone app only connects to https:// addresses. Set APP_URL to your public address.":
    "تطبيق الموبايل بيتصل بعناوين https:// بس. اكتب عنوانك العام في APP_URL.",
  "Bank message received. Waiting for manual confirmation.": "رسالة البنك وصلت ومستنية تأكيدك.",
  "The phone delivered this message more than a day late.": "الموبايل بعت الرسالة متأخرة أكتر من يوم.",
  "Add your bank to the allowed SMS senders to approve automatically.":
    "ضيف اسم البنك في المرسلين المسموحين عشان التأكيد يبقى تلقائي.",
  "Could not extract EGP amount": "المبلغ مش واضح في الرسالة.",
  "Not a credit notification": "مش رسالة إضافة فلوس.",
  "Notifications of messaging, mail and browser apps are never trusted":
    "إشعارات تطبيقات المراسلة والبريد والمتصفحات مش بتأكد دفع.",
  "Sender is not in the allowed bank senders list": "المرسل مش من البنوك المسموحة.",
  "Same transfer as an earlier message": "نفس التحويل وصل في رسالة قبلها.",
  "No active session found with matching payable amount": "مفيش أوردر مفتوح بالمبلغ ده.",
  "Auto-approved session": "الأوردر اتأكد تلقائي.",
  "Auto-matched via bank SMS": "اتأكد من رسالة البنك.",
  "Auto-matched via bank SMS, balance verified": "اتأكد من رسالة البنك والرصيد مطابق.",
  "Auto-matched via bank app notification": "اتأكد من إشعار تطبيق البنك.",
  "Matched via SMS Simulator": "اتأكد من رسالة تجربة.",
};

const ARABIC_PATTERNS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^Above the ([\d.]+) EGP auto-approve limit/, (m) => `أكبر من حد التأكيد التلقائي (${m[1]} جنيه). راجع تطبيق البنك الأول.`],
  [/^Needs review: (.+)$/, (m) => `مستني موافقتك: ${localize(m[1], "ar")}`],
  [/^Ambiguous: (\d+)/, (m) => `${m[1]} أوردرات مفتوحة بنفس المبلغ. فعّل القروش المميزة من الإعدادات.`],
  [/^Session \S+ was closed before/, () => "الأوردر اتقفل قبل ما الرسالة توصل. راجع التحويل بنفسك."],
];

export function localize(message: string, lang: Lang): string {
  if (lang !== "ar") return message;
  if (ARABIC[message]) return ARABIC[message];
  for (const [pattern, translate] of ARABIC_PATTERNS) {
    const match = message.match(pattern);
    if (match) return translate(match);
  }
  return message;
}

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; code?: string };

export async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<ApiResult<T>> {
  const isForm = options.body instanceof FormData;
  try {
    const res = await fetch(path, {
      method: options.method ?? "GET",
      cache: "no-store",
      headers: {
        ...(options.body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body: isForm
        ? (options.body as FormData)
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, status: res.status, data: data as T };
    return {
      ok: false,
      status: res.status,
      error: data.error || "Something went wrong. Try again.",
      code: data.code,
    };
  } catch {
    return { ok: false, status: 0, error: "No connection. Try again." };
  }
}

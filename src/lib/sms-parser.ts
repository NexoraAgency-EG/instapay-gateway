import { egpToPiasters } from "./money";

export interface ParsedSmsPayment {
  isCredit: boolean;
  isInstaPayRelated: boolean;
  amountPiasters: number | null;
  reference: string | null;
  senderIpa: string | null;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

// Every pattern below runs on text that went through normalizeText(), so Arabic
// is written here in its folded form: ا for أإآ, ي for ى, ه for ة.

/** Money arrived in the merchant's account. A message without one is never a payment. */
const CREDIT_PATTERN = new RegExp(
  [
    "اضافه|اضيف|ايداع|استلام|استلمت|تحويل وارد|حواله وارده",
    "(?:لحساب|لبطاقت|لمحفظت)(?:ك|كم)",
    "الي (?:حساب|بطاقت|محفظت|رصيد)(?:ك|كم)",
    "\\b(?:credited|received|deposited|incoming)\\b",
    "\\badded to\\b",
    "\\bto your (?:bank )?(?:account|card|wallet)\\b",
  ].join("|"),
  "i"
);

/** Money left the account. Always wins over a credit phrase in the same message. */
const DEBIT_PATTERN = new RegExp(
  [
    "خصم|سحب|شراء|تم دفع|تم سداد|تم ارسال",
    "من (?:حساب|بطاقت|محفظت|رصيد)(?:ك|كم)",
    "\\b(?:debited|deducted|withdrawn|withdrawal|purchase)\\b",
    "\\b(?:sent|paid) to\\b",
    "\\breceived by\\b",
    "\\bfrom your (?:bank )?(?:account|card|wallet)\\b",
    "\\byou (?:have )?(?:sent|paid|transferred)\\b",
    "\\btransferred to (?!your\\b)",
  ].join("|"),
  "i"
);

/** The transfer did not happen, or is a refund: neither is a customer payment. */
const NOT_A_PAYMENT_PATTERN = new RegExp(
  [
    "لم يتم|لم تتم|لم ينجح|فشل|مرفوض|تم رفض|تعذر|غير ناجح|تم الغاء|استرداد|قيد التنفيذ",
    "\\b(?:failed|declined|rejected|unsuccessful|cancelled|canceled|reversed|reversal|refund(?:ed)?|pending)\\b",
    "\\b(?:could not|cannot|not (?:completed|processed|been))\\b",
  ].join("|"),
  "i"
);

const INSTAPAY_KEYWORDS = [
  "instapay",
  "ipn",
  "انستاباي",
  "انستا باي",
  "شبكه المدفوعات اللحظيه",
  "تحويل لحظي",
];

const NUMBER = "(\\d[\\d,]*(?:\\.\\d{1,2})?)(?!\\d)";
const AMOUNT_PATTERN = new RegExp(
  [
    `(?:\\begp|\\bl\\.e\\.?|\\ble)\\s*[:\\-]?\\s*${NUMBER}`,
    `${NUMBER}\\s*(?:egp\\b|l\\.e|le\\b|ج\\.?\\s?م|جنيه)`,
    `(?:\\bamount|مبلغ|قيمه)(?: of)?\\s*[:\\-]?\\s*${NUMBER}`,
  ].join("|"),
  "gi"
);
const AMOUNT_LABEL_BEFORE = /(?:amount|مبلغ|قيمه)(?: of)?\s*[:\-]?\s*$/i;
/** Labels of figures that are not the transferred amount (balance, fees, limits). */
const OTHER_FIGURE_LABEL = /رصيد|متاح|رسوم|عموله|حد اقصي|balance|available|fees?\b|charge|limit/i;

function normalizeText(input: string): string {
  const arabicIndic = "٠١٢٣٤٥٦٧٨٩";
  const easternArabicIndic = "۰۱۲۳۴۵۶۷۸۹";
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternArabicIndic.indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",")
    .replace(/[\u064B-\u0652\u0640\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Returns the transferred amount, skipping balances and fees. When several
 * different figures could be the amount it returns null, so the message goes to
 * manual review instead of confirming an order on a guess.
 */
function extractAmountPiasters(text: string): number | null {
  const labelled = new Set<number>();
  const plain = new Set<number>();
  let previousEnd = 0;

  for (const match of text.matchAll(AMOUNT_PATTERN)) {
    const start = match.index;
    const before = text.slice(Math.max(previousEnd, start - 40), start);
    previousEnd = start + match[0].length;
    if (OTHER_FIGURE_LABEL.test(before)) continue;

    const value = Number.parseFloat((match[1] ?? match[2] ?? match[3]).replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0) continue;
    const isLabelled = match[3] !== undefined || AMOUNT_LABEL_BEFORE.test(before);
    (isLabelled ? labelled : plain).add(egpToPiasters(value));
  }

  const candidates = labelled.size > 0 ? labelled : plain;
  return candidates.size === 1 ? [...candidates][0] : null;
}

function extractReference(text: string): string | null {
  const patterns: RegExp[] = [
    /(?:\b(?:ref(?:erence)?|rrn|txn|tx|id)\b|رقم مرجعي|المرجعي|مرجع|رقم العمليه)\s*(?:no\.?|number|#|:|-)?\s*[:\-]?\s*(?=[A-Z]*\d)([A-Z0-9]{6,24})\b/i,
    /\b(IPN(?=[A-Z]*\d)[A-Z0-9]{5,20})\b/i,
    // Bare number, but never an Egyptian mobile: a payer's phone repeats across
    // payments and would make the second one look like a duplicate.
    /\b(?!01\d{9}\b)(\d{10,16})\b/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

/**
 * Parses Egyptian bank & InstaPay/IPN SMS or push notifications in Arabic & English.
 * Fails closed: anything not clearly an incoming, completed transfer is not a credit.
 */
export function parseIncomingPaymentMessage(rawText: string, sender = ""): ParsedSmsPayment {
  const text = normalizeText(rawText);
  const withSender = `${normalizeText(sender)} ${text}`.toLowerCase();

  const isInstaPayRelated = INSTAPAY_KEYWORDS.some((kw) => withSender.includes(kw));
  const isCredit =
    CREDIT_PATTERN.test(text) && !DEBIT_PATTERN.test(text) && !NOT_A_PAYMENT_PATTERN.test(text);

  const amountPiasters = extractAmountPiasters(text);
  const senderIpa = text.match(/\b([a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32})\b/)?.[1] ?? null;

  let confidence: "HIGH" | "MEDIUM" | "LOW" = "LOW";
  if (isCredit && amountPiasters !== null) {
    confidence = isInstaPayRelated ? "HIGH" : "MEDIUM";
  }

  return {
    isCredit,
    isInstaPayRelated,
    amountPiasters,
    reference: extractReference(text),
    senderIpa,
    confidence,
  };
}

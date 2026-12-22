import { egpToPiasters } from "./money";

export interface ParsedSmsPayment {
  isCredit: boolean;
  isInstaPayRelated: boolean;
  amountPiasters: number | null;
  reference: string | null;
  senderIpa: string | null;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

const CREDIT_KEYWORDS = [
  "credited",
  "received",
  "deposited",
  "added",
  "incoming",
  "transfer to your account",
  "تم اضافة",
  "تم إضافة",
  "تم استلام",
  "تم إيداع",
  "تم ايداع",
  "اضافة مبلغ",
  "إضافة مبلغ",
  "تحويل وارد",
  "استلام مبلغ",
  "وارد لحسابك",
  "بمبلغ",
];

const DEBIT_KEYWORDS = [
  "debited",
  "deducted",
  "withdrawn",
  "sent to",
  "paid to",
  "purchase",
  "تم خصم",
  "تم سحب",
  "تم تحويل مبلغ من",
  "خصم مبلغ",
  "مدفوعات",
];

const INSTAPAY_KEYWORDS = [
  "instapay",
  "ipn",
  "انستاباي",
  "إنستاباي",
  "انستا باي",
  "شبكة المدفوعات اللحظية",
  "تحويل لحظي",
  "@instapay",
];

function normalizeDigits(input: string): string {
  const arabicIndic = "٠١٢٣٤٥٦٧٨٩";
  const easternArabicIndic = "۰۱۲۳۴۵۶۷۸۹";
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternArabicIndic.indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}

/**
 * Parses Egyptian bank & InstaPay/IPN SMS or push notifications in Arabic & English.
 */
export function parseIncomingPaymentMessage(rawText: string, sender = ""): ParsedSmsPayment {
  const normalized = normalizeDigits(rawText).trim();
  const lower = `${sender} ${normalized}`.toLowerCase();

  const hasDebit = DEBIT_KEYWORDS.some((kw) => lower.includes(kw));
  const hasCredit = CREDIT_KEYWORDS.some((kw) => lower.includes(kw));
  const isInstaPayRelated = INSTAPAY_KEYWORDS.some((kw) => lower.includes(kw));

  // If message explicitly indicates outgoing debit without credit wording, reject as credit
  const isCredit = hasCredit && !hasDebit ? true : !hasDebit && isInstaPayRelated;

  // Extract amount in EGP (e.g., "EGP 1,250.17", "450.17 EGP", "150.25 جم", "مبلغ 500 جنيه")
  const amountPatterns: RegExp[] = [
    /(?:egp|le|l\.e\.?)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:egp|le|l\.e\.?|ج\.?م\.?|جنيه|جم)/i,
    /(?:amount|مبلغ|بمبلغ|قيمه|قيمة)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ];

  let amountPiasters: number | null = null;
  for (const pattern of amountPatterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      const numericStr = match[1].replace(/,/g, "");
      const parsed = Number.parseFloat(numericStr);
      if (Number.isFinite(parsed) && parsed > 0) {
        amountPiasters = egpToPiasters(parsed);
        break;
      }
    }
  }

  // Extract transaction reference / RRN / IPN ID
  const refPatterns: RegExp[] = [
    /(?:ref(?:erence)?|rrn|txn|tx|id|رقم مرجعي|المرجعي|مرجع|رقم العملية)\s*(?:no\.?|number|#|:|-)?\s*([A-Z0-9]{6,24})/i,
    /\b(IPN[A-Z0-9]{5,20})\b/i,
    /\b(\d{10,16})\b/,
  ];

  let reference: string | null = null;
  for (const pattern of refPatterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      reference = match[1].trim();
      break;
    }
  }

  // Extract sender IPA if present (e.g., user@instapay)
  const ipaMatch = normalized.match(/\b([a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32})\b/);
  const senderIpa = ipaMatch?.[1] ?? null;

  let confidence: "HIGH" | "MEDIUM" | "LOW" = "LOW";
  if (isCredit && isInstaPayRelated && amountPiasters !== null) {
    confidence = "HIGH";
  } else if (isCredit && amountPiasters !== null) {
    confidence = "MEDIUM";
  }

  return {
    isCredit,
    isInstaPayRelated,
    amountPiasters,
    reference,
    senderIpa,
    confidence,
  };
}

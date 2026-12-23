import { formatEgp } from "./money";

const MAX_SENDERS = 30;
const MAX_SENDER_LENGTH = 50;

const normalizeSender = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** Splits the stored list (commas or new lines), dropping blanks and repeats. */
export function parseSenderList(raw: string, maxLength = MAX_SENDER_LENGTH): string[] {
  const seen = new Set<string>();
  const senders: string[] = [];
  for (const part of raw.split(/[,،;\r\n]+/)) {
    const name = part.trim().replace(/\s+/g, " ").slice(0, maxLength);
    const key = normalizeSender(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    senders.push(name);
  }
  return senders.slice(0, MAX_SENDERS);
}

/** Exact match, ignoring case and extra spaces: "CIB-EG2" is not "CIB-EG". */
export function isAllowedSender(sender: string, allowed: string[]): boolean {
  const key = normalizeSender(sender);
  return key.length > 0 && allowed.some((name) => normalizeSender(name) === key);
}

/**
 * Why this amount needs a person, or null when it may be confirmed automatically.
 * A sender name can be spoofed, so this limit is what bounds the loss.
 */
export function amountReviewReason(
  amountPiasters: number,
  maxAutoApprovePiasters: number | null
): string | null {
  if (maxAutoApprovePiasters === null || amountPiasters <= maxAutoApprovePiasters) return null;
  return `Above the ${formatEgp(maxAutoApprovePiasters)} auto-approve limit. Check your bank app first.`;
}

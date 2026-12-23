import { prisma } from "./db";
import type { ParsedSmsPayment } from "./sms-parser";

/** Transfer fees are taken with the amount, and the message may not mention them. */
const MAX_DEBIT_FEE_PIASTERS = 2_500;

export const senderKey = (sender: string) => sender.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Checks the balance printed in a bank SMS against the last one known to be
 * genuine. Someone faking the bank's name does not know that balance, so a match
 * proves the message.
 *
 * The first balance is typed in by the merchant (setKnownBalance), and after that
 * it only moves on a match. It is deliberately not learned from an approved
 * payment: a customer who really paid could have sent the matching SMS himself,
 * with a balance of his choosing, to make his next fake one pass.
 */
export async function proveByBalance(sender: string, parsed: ParsedSmsPayment): Promise<boolean> {
  const { amountPiasters: amount, balancePiasters: balance } = parsed;
  if (amount === null || balance === null || (!parsed.isCredit && !parsed.isDebit)) return false;

  const key = senderKey(sender);
  const known = await prisma.bankBalance.findUnique({ where: { sender: key } });
  if (!known) return false;

  const expected = known.balancePiasters + (parsed.isCredit ? amount : -amount);
  const matches = parsed.isCredit
    ? balance === expected
    : balance <= expected && balance >= expected - MAX_DEBIT_FEE_PIASTERS;
  if (!matches) return false;

  // Only one message may use up a known balance, even if two arrive together.
  const { count } = await prisma.bankBalance.updateMany({
    where: { sender: key, balancePiasters: known.balancePiasters },
    data: { balancePiasters: balance },
  });
  return count > 0;
}

/** Stores the balance the merchant read in the bank app; null forgets it. */
export async function setKnownBalance(sender: string, balancePiasters: number | null) {
  const key = senderKey(sender);
  if (balancePiasters === null) {
    await prisma.bankBalance.deleteMany({ where: { sender: key } });
    return;
  }
  await prisma.bankBalance.upsert({
    where: { sender: key },
    create: { sender: key, balancePiasters },
    update: { balancePiasters },
  });
}

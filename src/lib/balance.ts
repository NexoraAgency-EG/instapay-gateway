import { prisma } from "./db";
import type { ParsedSmsPayment } from "./sms-parser";

const MAX_DEBIT_FEE_PIASTERS = 2_500;

export const senderKey = (sender: string) => sender.trim().replace(/\s+/g, " ").toLowerCase();

export async function proveByBalance(
  merchantId: string,
  sender: string,
  parsed: ParsedSmsPayment
): Promise<boolean> {
  const { amountPiasters: amount, balancePiasters: balance } = parsed;
  if (amount === null || balance === null || (!parsed.isCredit && !parsed.isDebit)) return false;

  const key = senderKey(sender);
  const known = await prisma.bankBalance.findUnique({
    where: { merchantId_sender: { merchantId, sender: key } },
  });
  if (!known) return false;

  const expected = known.balancePiasters + (parsed.isCredit ? amount : -amount);
  const matches = parsed.isCredit
    ? balance === expected
    : balance <= expected && balance >= expected - MAX_DEBIT_FEE_PIASTERS;
  if (!matches) return false;

  const { count } = await prisma.bankBalance.updateMany({
    where: { merchantId, sender: key, balancePiasters: known.balancePiasters },
    data: { balancePiasters: balance },
  });
  return count > 0;
}

export async function setKnownBalance(
  merchantId: string,
  sender: string,
  balancePiasters: number | null
) {
  const key = senderKey(sender);
  if (balancePiasters === null) {
    await prisma.bankBalance.deleteMany({ where: { merchantId, sender: key } });
    return;
  }
  await prisma.bankBalance.upsert({
    where: { merchantId_sender: { merchantId, sender: key } },
    create: { merchantId, sender: key, balancePiasters },
    update: { balancePiasters },
  });
}

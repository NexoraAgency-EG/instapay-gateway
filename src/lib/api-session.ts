import type { PaymentSession } from "@prisma/client";
import type { NextRequest } from "next/server";
import { piastersToEgp } from "./money";

export const SESSION_STATUSES = [
  "PENDING",
  "UNDER_REVIEW",
  "PAID",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
];

export const gatewayUrl = (req: NextRequest) =>
  (process.env.APP_URL || req.nextUrl.origin).replace(/\/+$/, "");

export function apiSession(s: PaymentSession, baseUrl: string) {
  return {
    id: s.id,
    status: s.status,
    orderRef: s.orderRef,
    title: s.title,
    amount: piastersToEgp(s.amountPiasters),
    payableAmount: piastersToEgp(s.payablePiasters),
    currency: s.currency,
    checkoutUrl: `${baseUrl}/pay/${s.id}`,
    verificationMethod: s.verificationMethod,
    senderIpa: s.senderIpa,
    transactionRef: s.transactionRef,
    metadata: s.metadata ? (JSON.parse(s.metadata) as unknown) : null,
    paidAt: s.paidAt?.toISOString() ?? null,
    expiresAt: s.expiresAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
  };
}

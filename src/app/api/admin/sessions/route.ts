import { NextResponse } from "next/server";
import { gatewayUrl } from "@/lib/api-session";
import { getMerchantId } from "@/lib/auth";
import { HttpError, readJson, route, tooMany } from "@/lib/http";
import { piastersToEgp } from "@/lib/money";
import { isLimited } from "@/lib/rate-limit";
import { parseSessionFields } from "@/lib/session-input";
import { createPaymentSession } from "@/lib/sessions";

export const POST = route(async (req) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) throw new HttpError(401, "unauthorized", "Unauthorized");
  if (isLimited(`links:${merchantId}`, 60, 60_000)) throw tooMany();
  const body = await readJson(req);
  const session = await createPaymentSession({
    ...parseSessionFields(body),
    merchantId,
    isPaymentLink: Boolean(body.isPaymentLink),
  });
  return NextResponse.json(
    {
      id: session.id,
      checkoutUrl: `${gatewayUrl(req)}/pay/${session.id}`,
      payableAmount: piastersToEgp(session.payablePiasters),
    },
    { status: 201 }
  );
});

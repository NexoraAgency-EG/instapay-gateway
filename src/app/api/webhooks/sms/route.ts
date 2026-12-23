import type { NextRequest } from "next/server";
import { DEFAULT_MERCHANT_ID } from "@/lib/mode";
import { POST as handle } from "./[merchantId]/route";

export function POST(req: NextRequest) {
  return handle(req, { params: Promise.resolve({ merchantId: DEFAULT_MERCHANT_ID }) });
}

import { NextRequest, NextResponse } from "next/server";
import { gatewayUrl } from "@/lib/api-session";
import { openApiDocument } from "@/lib/openapi";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return NextResponse.json(openApiDocument(gatewayUrl(req)), {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}

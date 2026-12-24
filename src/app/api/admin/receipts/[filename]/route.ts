import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { getMerchantId } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { UPLOADS_DIR } from "@/lib/receipts";

export const GET = route<{ params: Promise<{ filename: string }> }>(async (req, context) => {
  const merchantId = await getMerchantId(req);
  if (!merchantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { filename } = await context.params;
  const safeBasename = path.basename(filename);
  if (safeBasename !== filename || !/^[a-zA-Z0-9_.-]+$/.test(safeBasename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  // The name alone must not open another merchant's receipt.
  const owned = await prisma.paymentSession.findFirst({
    where: { merchantId, receiptImageName: safeBasename },
  });
  if (!owned) return NextResponse.json({ error: "Receipt not found" }, { status: 404 });

  const fullPath = path.join(UPLOADS_DIR, safeBasename);
  try {
    const fileBuffer = await fs.readFile(fullPath);
    const ext = path.extname(safeBasename).toLowerCase();
    const contentType =
      ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }
});

import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";

const UPLOADS_DIR = path.join(process.cwd(), "data", "uploads");

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { filename } = await context.params;
  const safeBasename = path.basename(filename);
  if (safeBasename !== filename || !/^[a-zA-Z0-9_.-]+$/.test(safeBasename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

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
}

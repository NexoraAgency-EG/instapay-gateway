import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";

const KEEP_DAYS = 30;

export async function backUpDaily(): Promise<void> {
  if (!process.env.DATA_DIR) return;
  const folder = path.join(process.env.DATA_DIR, "backups");
  await fs.mkdir(folder, { recursive: true });
  const name = `gateway-${new Date().toISOString().slice(0, 10)}.db`;
  const files = await fs.readdir(folder);
  if (files.includes(name)) return;

  const unfinished = path.join(folder, `${name}.${process.pid}.tmp`);
  await fs.rm(unfinished, { force: true });
  await prisma.$executeRawUnsafe("VACUUM INTO ?", unfinished);
  await fs.rename(unfinished, path.join(folder, name));

  const daily = [...files, name].filter((f) => /^gateway-\d{4}-\d\d-\d\d\.db$/.test(f)).sort();
  for (const old of daily.slice(0, -KEEP_DAYS)) await fs.rm(path.join(folder, old), { force: true });
}

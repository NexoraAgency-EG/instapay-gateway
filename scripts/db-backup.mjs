import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

process.env.TOKIO_WORKER_THREADS ||= "4";
const args = process.argv.slice(2);
const keep = Number(args.find((arg) => arg.startsWith("--keep="))?.slice(7)) || Infinity;
const target = args.find((arg) => !arg.startsWith("--"));
const folder = path.resolve(target || path.join(process.env.DATA_DIR || "data", "backups"));
fs.mkdirSync(folder, { recursive: true });
const file = path.join(folder, `gateway-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
const db = new PrismaClient();
await db.$executeRawUnsafe("VACUUM INTO ?", file);
await db.$disconnect();
console.log(file);

const copies = fs.readdirSync(folder).filter((name) => /^gateway-\d{4}-[\dTZ-]+\.db$/.test(name)).sort();
for (const old of copies.slice(0, Math.max(0, copies.length - keep))) fs.rmSync(path.join(folder, old));

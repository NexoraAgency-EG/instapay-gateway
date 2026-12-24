import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { PrismaClient } from "@prisma/client";

process.env.TOKIO_WORKER_THREADS ||= "4";
const FIRST_MIGRATION = "20261223000000_init";
const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
const prisma = (...args) =>
  execFileSync(process.execPath, [prismaCli, ...args], { stdio: "inherit" });

const db = new PrismaClient();
const rows = await db.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table'");
await db.$disconnect();
const tables = new Set(rows.map((row) => row.name));

if (tables.has("PaymentSession") && !tables.has("_prisma_migrations")) {
  if (!tables.has("Device")) {
    console.error(
      "This database is older than the first migration. Check out release commit 8476ab3, run `npx prisma db push`, then come back to this version."
    );
    process.exit(1);
  }
  prisma("migrate", "resolve", "--applied", FIRST_MIGRATION);
}
prisma("migrate", "deploy");

const upgraded = new PrismaClient();
await upgraded.$queryRawUnsafe("PRAGMA journal_mode = WAL");
await upgraded.$disconnect();

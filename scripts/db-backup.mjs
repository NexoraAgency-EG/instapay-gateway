import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const folder = path.resolve(process.argv[2] || "data/backups");
fs.mkdirSync(folder, { recursive: true });
const file = path.join(folder, `gateway-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
const db = new PrismaClient();
await db.$executeRawUnsafe("VACUUM INTO ?", file);
await db.$disconnect();
console.log(file);

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";

const isNew = !fs.existsSync(".env");
const password = crypto.randomBytes(12).toString("base64url");
if (isNew) {
  const example = fs
    .readFileSync(".env.example", "utf8")
    .replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD="${password}"`)
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET="${crypto.randomBytes(32).toString("hex")}"`);
  fs.writeFileSync(".env", example, { mode: 0o600 });
}
process.loadEnvFile(".env");
fs.mkdirSync("data/uploads", { recursive: true });

const run = (...args) => execFileSync(process.execPath, args, { stdio: "inherit" });
run(createRequire(import.meta.url).resolve("prisma/build/index.js"), "generate");
run("scripts/db-deploy.mjs");

console.log("\nReady. Start with: npm run dev (or npm run build && npm start)");
console.log("Dashboard: http://localhost:3000/dashboard");
if (isNew) console.log(`Username: admin\nPassword: ${password}\n(Both are saved in .env)`);

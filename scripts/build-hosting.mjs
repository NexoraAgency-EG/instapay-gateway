import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const root = process.cwd();
const insideProject = (target) => {
  const relative = path.relative(root, target);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
};

const dataDir = process.env.DATA_DIR || "";
const database = (process.env.DATABASE_URL || "").replace(/^file:/, "").split("?")[0];
if (!path.isAbsolute(dataDir) || insideProject(dataDir)) {
  fail("DATA_DIR must be a full path outside the project folder: every deployment replaces that folder.");
}
if (!path.isAbsolute(database) || insideProject(database)) {
  fail("DATABASE_URL must be file: and a full path outside the project folder, for example file:/home/USER/gateway-data/gateway.db");
}
fs.mkdirSync(path.join(dataDir, "uploads"), { recursive: true, mode: 0o700 });
fs.mkdirSync(path.dirname(database), { recursive: true, mode: 0o700 });

process.env.TOKIO_WORKER_THREADS ||= "4";
process.env.NEXT_BUILD_CPUS ||= "4";
const { resolve } = createRequire(import.meta.url);
const run = (...args) => execFileSync(process.execPath, args, { stdio: "inherit" });
run(resolve("prisma/build/index.js"), "generate");
run(resolve("next/dist/bin/next"), "build");
// The running version shares this database, so it changes only after a build that worked.
if (fs.existsSync(database)) run("scripts/db-backup.mjs", "--keep=30");
run("scripts/db-deploy.mjs");

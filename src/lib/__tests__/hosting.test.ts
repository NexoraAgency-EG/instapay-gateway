import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const outside = fs.mkdtempSync(path.join(os.tmpdir(), "ipg-hosting-"));
const run = (script: string, env: Record<string, string>, ...args: string[]) =>
  spawnSync(process.execPath, [script, ...args], { env: { ...process.env, ...env }, encoding: "utf8" });

describe("managed hosting", () => {
  after(() => fs.rmSync(outside, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

  it("refuses to build when a deployment would erase the data", () => {
    const safe = { DATA_DIR: outside, DATABASE_URL: `file:${path.join(outside, "gateway.db")}` };
    for (const env of [
      { ...safe, DATA_DIR: "" },
      { ...safe, DATA_DIR: path.resolve("data") },
      { ...safe, DATABASE_URL: "file:./dev.db" },
      { ...safe, DATABASE_URL: `file:${path.resolve("prisma", "live.db")}` },
    ]) {
      const result = run("scripts/build-hosting.mjs", env);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /outside the project folder/);
    }
  });

  it("keeps only the newest backups and nothing else is deleted", () => {
    const folder = path.join(outside, "backups");
    fs.mkdirSync(folder);
    const old = ["gateway-2026-01-01T00-00-00-000Z.db", "gateway-2026-01-02T00-00-00-000Z.db"];
    for (const name of [...old, "gateway-mine.db"]) fs.writeFileSync(path.join(folder, name), "");
    const env = { DATA_DIR: outside, DATABASE_URL: `file:${path.join(outside, "gateway.db").replace(/\\/g, "/")}` };
    const result = run("scripts/db-backup.mjs", env, "--keep=2");
    assert.equal(result.status, 0, result.stderr);
    const left = fs.readdirSync(folder);
    assert.equal(left.length, 3);
    assert.ok(left.includes(old[1]) && left.includes("gateway-mine.db") && !left.includes(old[0]));
  });

  it("backs up once a day and keeps 30 days", async () => {
    const dataDir = path.join(outside, "daily");
    const folder = path.join(dataDir, "backups");
    fs.mkdirSync(folder, { recursive: true });
    for (let day = 1; day <= 30; day++) {
      fs.writeFileSync(path.join(folder, `gateway-2026-01-${String(day).padStart(2, "0")}.db`), "");
    }
    process.env.DATA_DIR = dataDir;
    process.env.DATABASE_URL = `file:${path.join(outside, "gateway.db").replace(/\\/g, "/")}`;
    const { backUpDaily } = await import("../backup");
    const { prisma } = await import("../db");
    await backUpDaily();
    const today = `gateway-${new Date().toISOString().slice(0, 10)}.db`;
    const written = fs.statSync(path.join(folder, today)).mtimeMs;
    await backUpDaily();
    await prisma.$disconnect();
    delete process.env.DATA_DIR;
    assert.equal(fs.statSync(path.join(folder, today)).mtimeMs, written);
    const left = fs.readdirSync(folder);
    assert.equal(left.length, 30);
    assert.ok(!left.includes("gateway-2026-01-01.db"));
  });
});

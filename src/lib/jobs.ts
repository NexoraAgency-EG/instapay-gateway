import { backUpDaily } from "./backup";
import { alertOfflineDevices } from "./devices";
import { expireStaleSessions } from "./sessions";
import { retryDueWebhooks } from "./webhooks";

const INTERVAL_MS = 60_000;

export async function runJobs(): Promise<void> {
  for (const job of [expireStaleSessions, retryDueWebhooks, alertOfflineDevices, backUpDaily]) {
    try {
      await job();
    } catch (err) {
      console.error(`[jobs] ${job.name} failed:`, err instanceof Error ? err.message : err);
    }
  }
}

const state = globalThis as unknown as { ipgJobs?: NodeJS.Timeout };

export function startJobs(): void {
  if (state.ipgJobs) return;
  let running = false;
  state.ipgJobs = setInterval(async () => {
    if (running) return;
    running = true;
    await runJobs();
    running = false;
  }, INTERVAL_MS);
  state.ipgJobs.unref();
}

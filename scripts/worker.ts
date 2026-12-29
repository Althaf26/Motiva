import { existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

async function main() {
  for (const path of [".env.local", ".env"]) {
    if (existsSync(path)) process.loadEnvFile(path);
  }
  const { prisma } = await import("@/lib/prisma");
  const { runJobs } = await import("@/lib/jobs");
  const { enabledChannels } = await import("@/lib/delivery");
  const once = process.argv.includes("--once");
  const stop = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => stop.abort());
  }
  console.info("Motiva worker", { once, channels: enabledChannels() });
  try {
    while (!stop.signal.aborted) {
      try {
        const result = await runJobs();
        if (once || result.expiredSessions || result.estimatedDays ||
            result.remindersQueued || result.deliveriesProcessed) {
          console.info(JSON.stringify({ at: new Date().toISOString(), ...result }));
        }
      } catch (error) {
        const code = (error as { code?: string })?.code;
        console.error("WORKER_PASS_FAILED", code || "INTERNAL");
        if (once) process.exitCode = 1;
      }
      if (once) break;
      await sleep(30_000 - (Date.now() % 30_000), undefined, { signal: stop.signal }).catch(error => {
        if (!stop.signal.aborted) throw error;
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error("WORKER_START_OR_SHUTDOWN_FAILED");
  process.exitCode = 1;
});

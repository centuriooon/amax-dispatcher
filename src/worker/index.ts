import { runWorkerTick } from "@/worker/dispatcher";

const INTERVAL_MS = 30_000;
const globalWorker = globalThis as unknown as { amaxDispatcher?: NodeJS.Timeout };

function log(message: string) {
  // console.log writes to stdout, which Railway captures in the deploy logs.
  console.log(`[amax-dispatcher] ${new Date().toISOString()} ${message}`);
}

function run(source: "startup" | "interval") {
  void runWorkerTick().then((result) => {
    if (!result.ran) {
      log(`tick(${source}) skipped: a dispatcher tick is already running`);
      return;
    }
    const errors = result.errors.length ? ` errors=${JSON.stringify(result.errors)}` : "";
    log(`tick(${source}) polled=${result.polled} dispatched=${result.dispatched} durationMs=${result.durationMs}${errors}`);
  }).catch((error: unknown) => {
    console.error(`[amax-dispatcher] ${new Date().toISOString()} tick(${source}) failed:`,
      error instanceof Error ? error.message : "Unknown error");
  });
}

export function startDispatcher() {
  if (globalWorker.amaxDispatcher) {
    log(`dispatcher already running (pid=${process.pid})`);
    return;
  }
  globalWorker.amaxDispatcher = setInterval(() => run("interval"), INTERVAL_MS);
  globalWorker.amaxDispatcher.unref();
  const initial = setTimeout(() => run("startup"), 1_500);
  initial.unref();
  log(`started pid=${process.pid} intervalMs=${INTERVAL_MS} node=${process.version}`);
}

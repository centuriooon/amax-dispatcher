const globalWorker = globalThis as unknown as { amaxDispatcher?: NodeJS.Timeout };

function run() {
  void import("@/worker/dispatcher").then(({ runWorkerTick }) => runWorkerTick()).catch((error: unknown) => {
    console.error("Dispatcher tick failed:", error instanceof Error ? error.message : "Unknown error");
  });
}

export function startDispatcher() {
  if (globalWorker.amaxDispatcher) return;
  globalWorker.amaxDispatcher = setInterval(run, 30_000);
  globalWorker.amaxDispatcher.unref();
  const initial = setTimeout(run, 1_500);
  initial.unref();
  console.info("AMAX dispatcher started (30-second interval).");
}

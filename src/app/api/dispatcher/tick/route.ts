import { NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { runWorkerTick } from "@/worker/dispatcher";

/** Runs one dispatcher tick on demand so operators can force a poll/dispatch cycle. */
export const POST = protectedRoute(async () => {
  const result = await runWorkerTick();
  if (result.ran) {
    console.log(`[amax-dispatcher] manual tick polled=${result.polled} dispatched=${result.dispatched} durationMs=${result.durationMs}${result.errors.length ? ` errors=${JSON.stringify(result.errors)}` : ""}`);
  }
  return NextResponse.json({ result });
});

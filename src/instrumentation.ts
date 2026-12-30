export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { startDispatcher } = await import("@/worker");
    startDispatcher();
  } catch (error) {
    console.error("[amax-dispatcher] Failed to start the background worker:",
      error instanceof Error ? error.message : "Unknown error");
  }
}

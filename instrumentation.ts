import type { Instrumentation } from "next"

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getPostHogServer } = await import("./lib/posthog-server")
    getPostHogServer()

    // PostHog Logs: emit a startup line (not awaited) and flush buffered lines at shutdown only.
    const { logToPostHog, shutdownPostHogLogs, SeverityNumber } = await import("./lib/posthog-logs")
    logToPostHog(SeverityNumber.INFO, "plant-tracker server started", {
      node_env: process.env.NODE_ENV ?? "unknown",
    })
    process.once("SIGTERM", () => {
      void shutdownPostHogLogs()
    })
  }
}

// Next.js calls this when a Server Component, Route Handler or Server Action throws.
export const onRequestError: Instrumentation.onRequestError = async (error) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  try {
    const { getPostHogServer } = await import("./lib/posthog-server")
    const posthog = getPostHogServer()
    if (!posthog) return
    await posthog.captureExceptionImmediate(error)
  } catch {
    // Error reporting must never break the request
  }
}

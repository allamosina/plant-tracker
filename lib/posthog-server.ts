import { PostHog } from "posthog-node"

let posthogServer: PostHog | null = null

// Returns null when no token is configured, so a missing PostHog config never breaks the server.
export function getPostHogServer(): PostHog | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim()
  if (!token) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This warning stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured"
      )
    }
    return null
  }
  posthogServer ??= new PostHog(token, {
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com",
    flushAt: 1,
    flushInterval: 0,
    requestTimeout: 2000,
    fetchRetryCount: 0,
    // Uncaught exceptions and unhandled promise rejections, on the Node.js runtime only
    enableExceptionAutocapture: process.env.NEXT_RUNTIME === "nodejs",
  })
  return posthogServer
}

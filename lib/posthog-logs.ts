import { SeverityNumber, type Logger } from "@opentelemetry/api-logs"
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs"
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http"
import { resourceFromAttributes } from "@opentelemetry/resources"

export { SeverityNumber }

let loggerProvider: LoggerProvider | null = null
let postHogLogger: Logger | null = null
let warned = false

// Dedicated logger for PostHog Logs. Only lines emitted through it are exported; the app's
// existing console/other logging is untouched. Returns null when PostHog is not configured.
export function getPostHogLogger(): Logger | null {
  if (postHogLogger) return postHogLogger

  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim()
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim()
  if (!token || !host) {
    if (!warned && process.env.NODE_ENV !== "production") {
      warned = true
      const missing = !token ? "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN" : "NEXT_PUBLIC_POSTHOG_HOST"
      console.warn(
        `${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This warning stops appearing once ${missing} is configured`
      )
    }
    return null
  }

  loggerProvider = new LoggerProvider({
    resource: resourceFromAttributes({ "service.name": "plant-tracker" }),
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${host.replace(/\/+$/, "")}/i/v1/logs`,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }),
      }),
    ],
  })
  // Taken from the provider we built, not the global logs API.
  postHogLogger = loggerProvider.getLogger("plant-tracker")
  return postHogLogger
}

// Emit a log line to PostHog. Never throws and never waits on delivery.
export function logToPostHog(
  severityNumber: SeverityNumber,
  body: string,
  attributes?: Record<string, string | number | boolean>
): void {
  try {
    getPostHogLogger()?.emit({
      body,
      severityNumber,
      severityText: SeverityNumber[severityNumber]?.replace("SEVERITY_NUMBER_", ""),
      attributes,
    })
  } catch {
    // Logging must never break the app
  }
}

// Flush buffered lines. Call after the response (e.g. inside next/server `after`) or at shutdown.
export async function flushPostHogLogs(): Promise<void> {
  try {
    await loggerProvider?.forceFlush()
  } catch {
    // Ignore delivery failures
  }
}

export async function shutdownPostHogLogs(): Promise<void> {
  try {
    await loggerProvider?.shutdown()
  } catch {
    // Ignore delivery failures
  }
}

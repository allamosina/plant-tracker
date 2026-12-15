import { randomUUID } from 'crypto'
import Anthropic from '@anthropic-ai/sdk'
import { Anthropic as PostHogAnthropic } from '@posthog/ai/anthropic'
import { createClient } from '@/lib/supabase/server'
import { getPostHogServer } from '@/lib/posthog-server'

// The server process run is the session: the app has no conversation concept.
const AI_SESSION_ID = randomUUID()

/**
 * Builds the Anthropic client for a server action. When PostHog is configured the
 * client is PostHog's wrapper, which captures an $ai_generation event for each call;
 * otherwise it is the plain SDK client and `tracing` is empty.
 *
 * Spread `tracing` into the `messages.create` params. Each action run is one turn,
 * so it gets one trace id shared by every call it makes.
 */
export async function createTracedAnthropic(apiKey: string) {
  const posthog = getPostHogServer()
  if (!posthog) {
    return {
      client: new Anthropic({ apiKey }),
      tracing: {} as Record<string, unknown>,
      flush: async () => {},
    }
  }

  let distinctId: string | undefined
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.getUser()
    distinctId = data.user?.id
  } catch {
    // Anonymous generation when the user can't be resolved
  }

  return {
    // The wrapper extends the Anthropic client and stays call-compatible.
    client: new PostHogAnthropic({ apiKey, posthog }) as unknown as Anthropic,
    tracing: {
      ...(distinctId ? { posthogDistinctId: distinctId } : {}),
      posthogTraceId: randomUUID(),
      posthogProperties: { $ai_session_id: AI_SESSION_ID },
    } as Record<string, unknown>,
    // Server actions are short-lived, so send before returning; never fail the call.
    flush: async () => {
      await posthog.flush().catch(() => {})
    },
  }
}

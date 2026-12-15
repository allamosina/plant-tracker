import { createClient } from '@/lib/supabase/server'
import { NextResponse, after } from 'next/server'
import { flushPostHogLogs, logToPostHog, SeverityNumber } from '@/lib/posthog-logs'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      logToPostHog(SeverityNumber.WARN, 'auth callback code exchange failed', {
        endpoint: '/auth/callback',
        error_name: error.name,
      })
    } else {
      logToPostHog(SeverityNumber.INFO, 'auth callback code exchange succeeded', {
        endpoint: '/auth/callback',
      })
    }
    after(flushPostHogLogs)
  }

  return NextResponse.redirect(`${origin}${next}`)
}

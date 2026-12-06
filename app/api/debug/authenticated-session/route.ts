import { NextResponse } from "next/server"
import { auth0 } from "@/lib/auth0"
import { getMyAccountToken, getAudience as getMyAccountAudience } from "@/lib/auth0-myaccount"

// Backs AuthenticatedSessionDebug — unlike any route serving real app
// features, this one exists specifically to hand the current user's own
// tokens back to their own browser for jwt.io inspection. Same trust
// boundary as the session cookie itself (same-origin fetch, same user's own
// session) — but still a debug-only surface, so it's gated behind
// NEXT_PUBLIC_SHOW_DEBUG_WIDGETS and 404s outright when that's off.
const SHOW_DEBUG_WIDGETS = process.env.NEXT_PUBLIC_SHOW_DEBUG_WIDGETS !== "false"

export async function GET() {
  if (!SHOW_DEBUG_WIDGETS) {
    return NextResponse.json({ error: "Debug widgets are disabled" }, { status: 404 })
  }

  const session = await auth0.getSession()
  if (!session?.user) {
    return NextResponse.json({ session: null })
  }

  let accessToken: string | null = null
  let accessTokenError: string | null = null
  try {
    const tokenSet = await auth0.getAccessToken()
    accessToken = tokenSet.token
  } catch (err) {
    accessTokenError = err instanceof Error ? err.message : String(err)
  }

  // MRRT: exchanges the SAME refresh token this session already holds for
  // an access token on a different audience (the My Account API) — real
  // cross-audience exchange, not a simulation, so this does mint a fresh
  // token on every call (see getMyAccountToken's `refresh: true`).
  let mrrtToken: string | null = null
  let mrrtAudience: string | null = null
  let mrrtError: string | null = null
  try {
    mrrtToken = await getMyAccountToken()
    mrrtAudience = getMyAccountAudience()
  } catch (err) {
    mrrtError = err instanceof Error ? err.message : String(err)
  }

  return NextResponse.json({
    session: {
      sub: session.user.sub,
      email: session.user.email,
      idToken: session.tokenSet?.idToken ?? null,
      accessToken,
      accessTokenError,
      scope: session.tokenSet?.scope ?? null,
      audience: session.tokenSet?.audience ?? null,
      expiresAt: session.tokenSet?.expiresAt ?? null,
      mrrtToken,
      mrrtAudience,
      mrrtError,
    },
  })
}

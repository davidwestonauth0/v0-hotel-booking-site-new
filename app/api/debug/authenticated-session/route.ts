import { NextResponse } from "next/server"
import { auth0, BOOKINGS_AUDIENCE } from "@/lib/auth0"
import { getMyAccountToken, getAudience as getMyAccountAudience } from "@/lib/auth0-myaccount"

export const dynamic = "force-dynamic"

const SHOW_DEBUG_WIDGETS = process.env.NEXT_PUBLIC_SHOW_DEBUG_WIDGETS !== "false"

export async function GET() {
  if (!SHOW_DEBUG_WIDGETS) {
    return NextResponse.json({ error: "Debug widgets are disabled" }, { status: 404 })
  }
  if (!auth0) {
    return NextResponse.json({ session: null })
  }

  const session = await auth0.getSession()
  if (!session?.user) {
    return NextResponse.json({ session: null })
  }

  let accessToken: string | null = null
  let accessTokenError: string | null = null
  let scope: string | null = session.tokenSet?.scope ?? null
  let audience: string | null = session.tokenSet?.audience ?? (BOOKINGS_AUDIENCE || null)
  let expiresAt: number | null = session.tokenSet?.expiresAt ?? null

  try {
    const tokenSet = await auth0.getAccessToken()
    accessToken = tokenSet.token
    scope = tokenSet.scope ?? scope
    expiresAt = tokenSet.expiresAt ?? expiresAt
  } catch (err) {
    accessTokenError = err instanceof Error ? err.message : "Failed to get access token"
  }

  let mrrtToken: string | null = null
  let mrrtError: string | null = null
  try {
    mrrtToken = await getMyAccountToken()
  } catch (err) {
    mrrtError = err instanceof Error ? err.message : "Failed to get My Account token"
  }

  return NextResponse.json({
    session: {
      sub: session.user.sub ?? null,
      email: session.user.email ?? null,
      idToken: session.tokenSet?.idToken ?? null,
      accessToken,
      accessTokenError,
      scope,
      audience,
      expiresAt,
      mrrtToken,
      mrrtAudience: getMyAccountAudience(),
      mrrtError,
    },
  })
}

import { NextResponse } from "next/server"
import { auth0 } from "@/lib/auth0"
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
  try {
    const tokenSet = await auth0.getAccessToken()
    accessToken = tokenSet.token
  } catch (err) {
    accessTokenError = err instanceof Error ? err.message : "Failed to get access token"
  }

  let myAccountToken: string | null = null
  let myAccountTokenError: string | null = null
  try {
    myAccountToken = await getMyAccountToken()
  } catch (err) {
    myAccountTokenError = err instanceof Error ? err.message : "Failed to get My Account token"
  }

  return NextResponse.json({
    session: {
      user: session.user,
      idToken: session.tokenSet?.idToken ?? null,
      accessToken,
      accessTokenError,
      myAccountAudience: getMyAccountAudience(),
      myAccountToken,
      myAccountTokenError,
    },
  })
}

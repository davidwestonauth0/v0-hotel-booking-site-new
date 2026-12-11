import { type NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { auth0 } from "@/lib/auth0"
import { initiateConnectedAccount, buildConnectUrl } from "@/lib/auth0-myaccount"

/**
 * GET /auth/connect
 *
 * Entry point for the Token Vault connected-accounts popup/redirect flow.
 * TokenVaultConsent (or the manual "Add to calendar" button, for users
 * without a chat-tool context) opens this URL with connection, scopes[],
 * and returnTo, and expects to be redirected to the provider's consent
 * screen.
 */
export async function GET(request: NextRequest) {
  if (!auth0) {
    return NextResponse.json({ error: "Auth0 not configured" }, { status: 503 })
  }
  const session = await auth0.getSession()
  if (!session?.user) {
    const loginUrl = new URL("/auth/login", request.nextUrl.origin)
    loginUrl.searchParams.set("returnTo", request.nextUrl.pathname + request.nextUrl.search)
    return NextResponse.redirect(loginUrl)
  }

  const { searchParams } = new URL(request.url)
  const connection = searchParams.get("connection")
  const returnTo = searchParams.get("returnTo") ?? "/"
  const scopes = searchParams.getAll("scopes").filter(Boolean)

  if (!connection) {
    return NextResponse.json({ error: "connection is required" }, { status: 400 })
  }

  const appBaseUrl = process.env.APP_BASE_URL || request.nextUrl.origin
  const callbackUri = `${appBaseUrl}/api/account/connected-accounts/callback`
  const state = crypto.randomUUID()

  try {
    const result = await initiateConnectedAccount({
      connection,
      redirectUri: callbackUri,
      state,
      scopes: scopes.length ? scopes : undefined,
    })

    const jar = await cookies()
    jar.set(
      "ca_connect_session",
      JSON.stringify({ authSession: result.auth_session, state, redirectUri: callbackUri, returnTo }),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: result.expires_in ?? 600,
        path: "/",
      },
    )

    return NextResponse.redirect(buildConnectUrl(result))
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    const errorUrl = new URL(returnTo === "/close" ? "/close" : "/auth/error", request.nextUrl.origin)
    errorUrl.searchParams.set("error_description", message)
    return NextResponse.redirect(errorUrl)
  }
}

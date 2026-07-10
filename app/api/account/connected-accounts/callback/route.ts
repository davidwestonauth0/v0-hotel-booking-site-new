import { type NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { auth0 } from "@/lib/auth0"
import { completeConnectedAccount, MyAccountApiError } from "@/lib/auth0-myaccount"

function redirectTo(request: NextRequest, base: string, params: Record<string, string>) {
  const url = new URL(base, request.nextUrl.origin)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return NextResponse.redirect(url)
}

export async function GET(request: NextRequest) {
  if (!auth0) return redirectTo(request, "/", { ca_error: "Auth0 not configured" })
  const session = await auth0.getSession()
  if (!session?.user) return redirectTo(request, "/", { ca_error: "Session expired" })

  const { searchParams } = new URL(request.url)
  const connectCode = searchParams.get("connect_code") ?? searchParams.get("code")
  const returnedState = searchParams.get("state")
  const oauthError = searchParams.get("error")
  const oauthErrorDesc = searchParams.get("error_description")

  if (oauthError) {
    return redirectTo(request, "/", { ca_error: oauthErrorDesc ?? oauthError })
  }

  if (!connectCode || !returnedState) {
    return redirectTo(request, "/", { ca_error: "Missing connect_code or state" })
  }

  const jar = await cookies()
  const raw = jar.get("ca_connect_session")?.value
  jar.delete("ca_connect_session")

  if (!raw) {
    return redirectTo(request, "/", { ca_error: "Connect session expired or missing" })
  }

  let stored: { authSession: string; state: string; redirectUri: string; returnTo?: string }
  try {
    stored = JSON.parse(raw) as { authSession: string; state: string; redirectUri: string; returnTo?: string }
  } catch {
    return redirectTo(request, "/", { ca_error: "Malformed connect session" })
  }

  const returnTo = stored.returnTo ?? "/"

  if (stored.state !== returnedState) {
    return redirectTo(request, returnTo, { ca_error: "State mismatch — possible CSRF" })
  }

  try {
    const account = await completeConnectedAccount({
      authSession: stored.authSession,
      connectCode,
      redirectUri: stored.redirectUri,
    })
    return redirectTo(request, returnTo, { ca_connected: account.connection })
  } catch (err) {
    const message =
      err instanceof MyAccountApiError ? err.message : err instanceof Error ? err.message : "Unknown error"
    return redirectTo(request, returnTo, { ca_error: message })
  }
}

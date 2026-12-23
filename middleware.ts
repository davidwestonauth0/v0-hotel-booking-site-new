import type { NextRequest } from "next/server"
import { auth0 } from "./lib/auth0"
import {
  getAudience as getMyAccountAudience,
  AUTH_METHODS_SCOPES,
  CA_SCOPES,
  PROFILE_SCOPES,
  CONSENTS_SCOPES,
} from "./lib/auth0-myaccount"

export async function middleware(request: NextRequest) {
  const response = await auth0.middleware(request)

  const isPrefetch =
    request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("sec-purpose")?.includes("prefetch")

  if (response && !isPrefetch && request.nextUrl.pathname.startsWith("/profile")) {
    const myAccountAudience = getMyAccountAudience()
    for (const scope of [AUTH_METHODS_SCOPES, CA_SCOPES, PROFILE_SCOPES, CONSENTS_SCOPES]) {
      try {
        await auth0.getAccessToken(request, response, { audience: myAccountAudience, scope })
      } catch {
        // Best-effort; the page's own call surfaces the real error.
      }
    }
  }

  return response
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|api/mcp|api/kiosk|api/ucp|api/ucp-demo|kiosk|auth).*)",
  ],
}

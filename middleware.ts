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

  // Warm the My Account tokens the /profile page needs, here in middleware
  // where getAccessToken(req, res) can persist a refreshed token set onto the
  // response cookies (Server Components can't). Two things keep this from
  // hammering Auth0 with refresh_token grants:
  //  - Sequential, not Promise.all: each call reads the session, adds its
  //    (audience, scope) token to the cache and writes the session back. Run in
  //    parallel they overwrite each other, so only one token survives and every
  //    later request refreshes the rest again.
  //  - Skip prefetches (<Link> in the viewport etc.): they never render the page.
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
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|api/kiosk|kiosk|auth).*)",
  ],
}

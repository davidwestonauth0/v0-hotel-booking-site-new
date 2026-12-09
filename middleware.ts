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

  if (response && request.nextUrl.pathname.startsWith("/profile")) {
    const myAccountAudience = getMyAccountAudience()
    await Promise.allSettled([
      auth0.getAccessToken(request, response, { audience: myAccountAudience, scope: AUTH_METHODS_SCOPES }),
      auth0.getAccessToken(request, response, { audience: myAccountAudience, scope: CA_SCOPES }),
      auth0.getAccessToken(request, response, { audience: myAccountAudience, scope: PROFILE_SCOPES }),
      auth0.getAccessToken(request, response, { audience: myAccountAudience, scope: CONSENTS_SCOPES }),
    ])
  }

  return response
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|api/kiosk|kiosk|\\.well-known|auth).*)",
  ],
}

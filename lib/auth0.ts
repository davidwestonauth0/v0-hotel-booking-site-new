import { Auth0Client } from "@auth0/nextjs-auth0/server"
import { NextResponse } from 'next/server'

export function getDomain(): string {
  const issuerUrl = process.env.AUTH0_ISSUER_BASE_URL || process.env.AUTH0_DOMAIN || ""
  return issuerUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")
}

export const auth0 = new Auth0Client({
  authorizationParameters: {
    // Requesting the Bookings API audience up front means the login's own
    // access token (and refresh token) already covers it — no reliance on
    // Multi-Resource Refresh Tokens for this particular audience. Other
    // audiences (e.g. the My Account API) are still obtained via MRRT.
    audience: process.env.BOOKINGS_AUDIENCE,
    scope: "openid profile email offline_access hotels:read hotels:write",
  },

    async beforeSessionSaved(session, idToken) {

      // 1. Add your custom attribute to the user object
      console.log(idToken);

      // Example: You can also access claims from the idToken if needed
      // session.user.providerInfo = idToken.sub;

      // 2. CRITICAL: You must return the modified session
      return session;
    },

async onCallback(error, context, session) {
    // redirect the user to a custom error page
    if (error) {
      console.error("Auth0 callback error:", error)

      const cause = error.cause instanceof Error ? error.cause : undefined

      if (cause?.message?.includes("client requires organization membership")) {
        return NextResponse.redirect(
          new URL(`https://hotelzero.westondemos.co.uk/auth/login`)
        );
      }

      const errorUrl = new URL("/error", process.env.APP_BASE_URL)
      errorUrl.searchParams.set("error", (cause as any)?.code || error.code || "unknown_error")
      errorUrl.searchParams.set(
        "error_description",
        cause?.message || error.message || "An unknown error occurred while signing in."
      )
      return NextResponse.redirect(errorUrl)
    }

    console.log(session.user);

    if (session.user.org_id) {
                  return NextResponse.redirect(
                    new URL(`https://b2b.hotelzero.westondemos.co.uk/auth/login?organisation=${session.user.org_id}`)
                  );
    } else {
    //console.log(context)

        // complete the redirect to the provided returnTo URL
        return NextResponse.redirect(
          new URL(context.returnTo || "/", process.env.APP_BASE_URL)
        );
    }
  }


});

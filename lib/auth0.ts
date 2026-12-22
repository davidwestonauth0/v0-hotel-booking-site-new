import { Auth0Client } from "@auth0/nextjs-auth0/server"
import { NextResponse } from "next/server"
import { authSessionStore } from "@/lib/auth0-session-store"
import { poppyConfig } from "@/lib/poppy-config"

export const BOOKINGS_AUDIENCE = process.env.BOOKINGS_AUDIENCE || ""

export const SESSION_SCOPE =
  "openid profile email offline_access hotels:read hotels:write"

export const STEPUP_SCOPE = "hotels:stepup"

export interface ActorClaim {
  sub?: string
  email?: string
  [key: string]: unknown
}

function decodeJwtPayload(token: string | undefined): Record<string, unknown> | null {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length < 2) return null
  try {
    const json = Buffer.from(parts, "base64url").toString("utf8")
    return JSON.parse(json) as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * Extracts the RFC 8693 `act` claim set by a Custom Token Exchange
 * `setActor()` Action. Checks `session.user.act` first, then falls back to
 * the raw ID token and access token payloads because @auth0/nextjs-auth0 v4
 * strips non-standard OIDC claims from `session.user`.
 */
export function extractActorClaim(session: {
  user?: Record<string, unknown>
  tokenSet?: { idToken?: string; accessToken?: string }
} | null | undefined): ActorClaim | undefined {
  if (!session) return undefined
  const candidates = [
    session.user?.act,
    decodeJwtPayload(session.tokenSet?.idToken)?.act,
    decodeJwtPayload(session.tokenSet?.accessToken)?.act,
  ]
  for (const act of candidates) {
    if (act && typeof act === "object") {
      return act as ActorClaim
    }
  }
  return undefined
}

export function getDomain(): string {
  const issuerUrl = process.env.AUTH0_ISSUER_BASE_URL || process.env.AUTH0_DOMAIN || ""
  return issuerUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")
}

// The Management API isn't served on a custom domain. Falls back to
// getDomain() for tenants without a custom domain, where it's already canonical.
export function getCanonicalDomain(): string {
  const canonical = process.env.AUTH0_CANONICAL_DOMAIN || ""
  return canonical ? canonical.replace(/^https?:\/\//, "").replace(/\/+$/, "") : getDomain()
}

export const auth0 = new Auth0Client({
  // Stateful Supabase session store — enables Back-Channel Logout
  // (deleteByLogoutToken) and keeps session cookies small.
  sessionStore: authSessionStore,

  // Native @auth0/nextjs-auth0 >= 4.33.0 anonymous session support.
  anonymousSession: {
    enabled: true,
    audience: BOOKINGS_AUDIENCE || undefined,
    scope: "hotels:read hotels:write",
  },

  authorizationParameters: {
    audience: BOOKINGS_AUDIENCE || undefined,
    scope: SESSION_SCOPE,
  },

  poppy: { config: poppyConfig },

  async beforeSessionSaved(session, idToken) {
    console.log(idToken)
    return session
  },

  async onCallback(error, context, session) {
    if (error) {
      console.error("Auth0 callback error:", error)

      const cause = error.cause instanceof Error ? error.cause : undefined

      if (cause?.message?.includes("client requires organization membership")) {
        return NextResponse.redirect(
          new URL(`https://hotelzero.westondemos.co.uk/auth/login`),
        )
      }

      const errorUrl = new URL("/error", process.env.APP_BASE_URL)
      errorUrl.searchParams.set("error", (cause as any)?.code || error.code || "unknown_error")
      errorUrl.searchParams.set(
        "error_description",
        cause?.message || error.message || "An unknown error occurred while signing in.",
      )
      return NextResponse.redirect(errorUrl)
    }

    console.log(session?.user)

    if (session?.user.org_id) {
      return NextResponse.redirect(
        new URL(
          `https://b2b.hotelzero.westondemos.co.uk/auth/login?organization=${session.user.org_id}`,
        ),
      )
    } else {
      return NextResponse.redirect(
        new URL(context.returnTo || "/", process.env.APP_BASE_URL),
      )
    }
  },
})

/**
 * Pure read of the session's cached token data — never calls getAccessToken()
 * and so can never trigger a silent refresh_token grant. Used to gate
 * sensitive-scope step-up.
 */
export async function sessionHasScope(
  scope: string,
  audience?: string,
): Promise<boolean> {
  if (!auth0) return false
  let session
  try {
    session = await auth0.getSession()
  } catch {
    return false
  }
  if (!session) return false

  const globalAudience = BOOKINGS_AUDIENCE || undefined
  const matchesAudience =
    !audience || audience === (session.tokenSet.audience ?? globalAudience)
  const grantedScope = matchesAudience
    ? session.tokenSet.scope
    : session.accessTokens?.find((t) => t.audience === audience)?.scope

  return Boolean(grantedScope?.split(" ").includes(scope))
}

/**
 * Build a /auth/login URL requesting the sensitive step-up scope alongside
 * SESSION_SCOPE so existing scopes (hotels:read, hotels:write, …) are
 * preserved on the newly minted token.
 */
export function buildStepUpUrl(returnTo: string = "/profile"): string {
  const params = new URLSearchParams({
    scope: `${SESSION_SCOPE} ${STEPUP_SCOPE}`,
    returnTo,
    correlation_id: crypto.randomUUID(),
  })
  return `/auth/login?${params.toString()}`
}

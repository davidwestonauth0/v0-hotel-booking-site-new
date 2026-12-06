export const BOOKINGS_AUDIENCE = process.env.BOOKINGS_AUDIENCE || ""

export const SESSION_SCOPE =
  "openid profile email offline_access hotels:read hotels:write"

export const STEPUP_SCOPE = "hotels:stepup"

/**
 * Pure read of the session's cached token data — never calls getAccessToken()
 * and so can never trigger a silent refresh_token grant. Used to gate
 * sensitive-scope step-up: if the granted scope isn't already cached, the
 * caller must redirect through an interactive /authorize transaction
 * (buildStepUpUrl) rather than let the SDK silently re-mint a token via
 * refresh_token (which bypasses the Login-flow step-up Action).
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

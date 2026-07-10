import "server-only"
import { ApiClient, VerifyAccessTokenError } from "@auth0/auth0-api-js"

import { getDomain } from "@/lib/auth0"

export const BOOKINGS_AUDIENCE = process.env.BOOKINGS_AUDIENCE || ""

export class BookingsAuthError extends Error {
  constructor(
    public readonly description: string,
    public readonly errorCode: "invalid_token" | "invalid_request" = "invalid_token",
  ) {
    super(description)
    this.name = "BookingsAuthError"
  }

  toResponse(): Response {
    return new Response(JSON.stringify({ error: this.errorCode, error_description: this.description }), {
      status: 401,
      headers: {
        "Content-Type": "application/json",
        "WWW-Authenticate": `Bearer error="${this.errorCode}", error_description="${this.description.replace(/"/g, "'")}"`,
      },
    })
  }
}

export interface BookingsAccess {
  sub: string
  scope: string[]
  clientId?: string
  /** Present when the token was minted within an Auth0 Organization context (the B2B app). */
  orgId?: string
}

let apiClient: ApiClient | null = null

function getApiClient(): ApiClient {
  const domain = getDomain()
  if (!domain || !BOOKINGS_AUDIENCE) {
    throw new BookingsAuthError("Bookings API auth is not configured", "invalid_request")
  }
  if (!apiClient) {
    apiClient = new ApiClient({ domain, audience: BOOKINGS_AUDIENCE })
  }
  return apiClient
}

export async function verifyBookingsAccess(request: Request): Promise<BookingsAccess> {
  const authHeader = request.headers.get("authorization") ?? ""
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  if (!match) {
    throw new BookingsAuthError(`Authorization header must be 'Bearer <token>' (got: ${authHeader.split(/\s+/)[0] || "none"})`)
  }

  try {
    const decoded = await getApiClient().verifyAccessToken({ accessToken: match[1].trim() })
    if (typeof decoded.sub !== "string") {
      throw new BookingsAuthError("Access token missing sub claim")
    }
    return {
      sub: decoded.sub,
      scope: typeof decoded.scope === "string" ? decoded.scope.split(" ").filter(Boolean) : [],
      clientId: (decoded.client_id as string | undefined) ?? (decoded.azp as string | undefined),
      orgId: decoded.org_id as string | undefined,
    }
  } catch (err) {
    if (err instanceof VerifyAccessTokenError) {
      throw new BookingsAuthError(`Access token validation failed: ${err.message}`)
    }
    throw err
  }
}

export function requireScope(access: BookingsAccess, scope: string): void {
  if (!access.scope.includes(scope)) {
    throw new BookingsAuthError(`Missing required scope: ${scope}`, "invalid_request")
  }
}

/** Returns the verified access object, or a Response (401) on failure. */
export async function tryVerifyBookingsAccess(request: Request): Promise<BookingsAccess | Response> {
  try {
    return await verifyBookingsAccess(request)
  } catch (err) {
    if (err instanceof BookingsAuthError) return err.toResponse()
    return new BookingsAuthError(err instanceof Error ? err.message : "Unknown auth error").toResponse()
  }
}

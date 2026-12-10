import "server-only"
import { decodeJwt } from "jose"

import { AUTH0_DOMAIN } from "@/lib/mcp/config"
import { BOOKINGS_AUDIENCE } from "@/lib/api/auth-bookings"
import type { Booking, BookingWithDetails } from "@/lib/bookings"
import { recordTokenExchange } from "@/lib/debug-token-log"

const APP_BASE_URL =
  process.env.APP_BASE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")

interface ExchangedToken {
  accessToken: string
  expiresAt: number
}

const tokenCache = new Map<string, ExchangedToken>()

function cacheKey(userMcpToken: string): string {
  try {
    const claims = decodeJwt(userMcpToken)
    return `${claims.sub ?? ""}:${claims.jti ?? userMcpToken.slice(-32)}`
  } catch {
    return userMcpToken
  }
}

interface TokenEndpointResponse {
  access_token: string
  expires_in: number
}

export class BookingsTokenExchangeError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "BookingsTokenExchangeError"
  }
}

/**
 * Exchanges the caller's MCP-audience access token for a Bookings-audience
 * one (RFC 8693 on-behalf-of token exchange), so the MCP tool can call the
 * same audience-protected /api/bookings the website itself uses — instead of
 * writing to the database directly. No DPoP: optional for token exchange
 * per Auth0's docs, and consistent with the rest of this app's Auth0 setup.
 */
async function exchangeUserTokenForBookings(userMcpToken: string): Promise<ExchangedToken> {
  if (!AUTH0_DOMAIN) throw new BookingsTokenExchangeError("AUTH0_DOMAIN is not configured")
  if (!BOOKINGS_AUDIENCE) throw new BookingsTokenExchangeError("BOOKINGS_AUDIENCE is not configured")

  const clientId = process.env.MCP_CLIENT_ID
  const clientSecret = process.env.MCP_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new BookingsTokenExchangeError("MCP_CLIENT_ID and MCP_CLIENT_SECRET are required for the MCP → Bookings token exchange")
  }

  const cached = tokenCache.get(cacheKey(userMcpToken))
  if (cached && cached.expiresAt - 30_000 > Date.now()) {
    return cached
  }

  const tokenUrl = `https://${AUTH0_DOMAIN}/oauth/token`
  const params = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: userMcpToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
    requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
    audience: BOOKINGS_AUDIENCE,
    scope: "hotels:read hotels:write",
    client_id: clientId,
    client_secret: clientSecret,
  })

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: params.toString(),
    cache: "no-store",
  })

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const body = (await res.json()) as { error?: string; error_description?: string }
      detail = body.error_description || body.error || detail
    } catch {
      /* ignore */
    }
    throw new BookingsTokenExchangeError(`Token exchange failed: ${detail}`, res.status)
  }

  const body = (await res.json()) as TokenEndpointResponse
  const exchanged: ExchangedToken = {
    accessToken: body.access_token,
    expiresAt: Date.now() + body.expires_in * 1000,
  }
  try {
    recordTokenExchange({
      label: "MCP → Bookings (OBO)",
      audience: BOOKINGS_AUDIENCE,
      scope: "hotels:read hotels:write",
      subjectSub: decodeJwt(userMcpToken).sub as string | undefined,
      accessToken: exchanged.accessToken,
    })
  } catch {
    /* best-effort debug log only, never block the real exchange on this */
  }
  tokenCache.set(cacheKey(userMcpToken), exchanged)
  return exchanged
}

async function callBookingsApi<T>(
  userMcpToken: string,
  call: { method: "GET" | "POST"; body?: unknown },
): Promise<T> {
  const { accessToken } = await exchangeUserTokenForBookings(userMcpToken)
  const url = `${APP_BASE_URL}/api/bookings`

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  }
  let body: BodyInit | undefined
  if (call.body !== undefined) {
    headers["Content-Type"] = "application/json"
    body = JSON.stringify(call.body)
  }

  const res = await fetch(url, { method: call.method, headers, body, cache: "no-store" })
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const errBody = (await res.json()) as { error?: string; error_description?: string }
      detail = errBody.error_description || errBody.error || detail
    } catch {
      /* ignore */
    }
    throw new Error(`Bookings API call failed: ${detail}`)
  }
  return (await res.json()) as T
}

/**
 * Calls /api/bookings with a bearer token that's already scoped to
 * BOOKINGS_AUDIENCE (e.g. a CIBA-issued token from a high-value approval) —
 * no OBO exchange, unlike mcpCreateBooking().
 */
async function callBookingsApiWithBearerToken<T>(
  accessToken: string,
  call: { method: "GET" | "POST"; body?: unknown },
): Promise<T> {
  const url = `${APP_BASE_URL}/api/bookings`
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  }
  let body: BodyInit | undefined
  if (call.body !== undefined) {
    headers["Content-Type"] = "application/json"
    body = JSON.stringify(call.body)
  }
  const res = await fetch(url, { method: call.method, headers, body, cache: "no-store" })
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const errBody = (await res.json()) as { error?: string; error_description?: string }
      detail = errBody.error_description || errBody.error || detail
    } catch {
      /* ignore */
    }
    throw new Error(`Bookings API call failed: ${detail}`)
  }
  return (await res.json()) as T
}

export interface McpCreateBookingInput {
  hotelId: string
  roomId: string
  checkIn: string
  checkOut: string
  guests: number
  guestName: string
  guestEmail: string
}

export async function mcpCreateBooking(userMcpToken: string, input: McpCreateBookingInput): Promise<Booking> {
  const json = await callBookingsApi<{ booking: Booking }>(userMcpToken, { method: "POST", body: input })
  return json.booking
}

export async function mcpListBookings(userMcpToken: string): Promise<BookingWithDetails[]> {
  const json = await callBookingsApi<{ bookings: BookingWithDetails[] }>(userMcpToken, { method: "GET" })
  return json.bookings ?? []
}

export async function createBookingWithBearerToken(
  accessToken: string,
  input: McpCreateBookingInput,
): Promise<Booking> {
  const json = await callBookingsApiWithBearerToken<{ booking: Booking }>(accessToken, {
    method: "POST",
    body: input,
  })
  return json.booking
}

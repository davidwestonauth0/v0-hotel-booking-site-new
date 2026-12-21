import "server-only"
import { decodeJwt } from "jose"
import { AUTH0_DOMAIN, UCP_SERVER_URL } from "@/lib/ucp/config"
import { BOOKINGS_AUDIENCE } from "@/lib/api/auth-bookings"
import type { Booking, BookingWithDetails } from "@/lib/bookings"
import { recordTokenExchange } from "@/lib/debug-token-log"

interface ExchangedToken {
  accessToken: string
  expiresAt: number
}

const tokenCache = new Map<string, ExchangedToken>()

function cacheKey(ucpToken: string): string {
  try {
    const claims = decodeJwt(ucpToken)
    return `${claims.sub ?? ""}:${claims.jti ?? ucpToken.slice(-32)}`
  } catch {
    return ucpToken
  }
}

async function exchangeUcpTokenForBookings(ucpToken: string): Promise<ExchangedToken> {
  if (!AUTH0_DOMAIN) throw new Error("AUTH0_DOMAIN is not configured")
  if (!BOOKINGS_AUDIENCE) throw new Error("BOOKINGS_AUDIENCE is not configured")

  const clientId = process.env.UCP_CLIENT_ID
  const clientSecret = process.env.UCP_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new Error("UCP_CLIENT_ID and UCP_CLIENT_SECRET are required for the UCP → Bookings token exchange")
  }

  const key = cacheKey(ucpToken)
  const cached = tokenCache.get(key)
  if (cached && cached.expiresAt - 30_000 > Date.now()) return cached

  const params = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: ucpToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
    requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
    audience: BOOKINGS_AUDIENCE,
    scope: "hotels:read hotels:write",
    client_id: clientId,
    client_secret: clientSecret,
  })

  const res = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: params.toString(),
    cache: "no-store",
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`UCP OBO token exchange failed (${res.status}): ${text}`)
  }

  const body = (await res.json()) as { access_token: string; expires_in: number }
  const exchanged: ExchangedToken = {
    accessToken: body.access_token,
    expiresAt: Date.now() + body.expires_in * 1000,
  }

  try {
    recordTokenExchange({
      label: "UCP → Bookings (OBO)",
      audience: BOOKINGS_AUDIENCE,
      scope: "hotels:read hotels:write",
      subjectSub: decodeJwt(ucpToken).sub as string | undefined,
      accessToken: exchanged.accessToken,
    })
  } catch {
    // best-effort debug log only
  }

  tokenCache.set(key, exchanged)
  return exchanged
}

async function callBookingsApi<T>(
  ucpToken: string,
  call: { method: "GET" | "POST"; body?: unknown },
): Promise<T> {
  const { accessToken } = await exchangeUcpTokenForBookings(ucpToken)
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  }
  let body: BodyInit | undefined
  if (call.body !== undefined) {
    headers["Content-Type"] = "application/json"
    body = JSON.stringify(call.body)
  }

  const res = await fetch(`${UCP_SERVER_URL}/api/bookings`, {
    method: call.method,
    headers,
    body,
    cache: "no-store",
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Bookings API call failed (${res.status}): ${text}`)
  }
  return (await res.json()) as T
}

export interface UcpCreateBookingInput {
  hotelId: string
  roomId: string
  checkIn: string
  checkOut: string
  guests: number
  guestName: string
  guestEmail: string
}

export async function ucpListBookings(ucpToken: string): Promise<BookingWithDetails[]> {
  const json = await callBookingsApi<{ bookings: BookingWithDetails[] }>(ucpToken, { method: "GET" })
  return json.bookings ?? []
}

export async function ucpCreateBooking(
  ucpToken: string,
  input: UcpCreateBookingInput,
): Promise<Booking> {
  const json = await callBookingsApi<{ booking: Booking }>(ucpToken, {
    method: "POST",
    body: input,
  })
  return json.booking
}

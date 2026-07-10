import "server-only"

import { auth0 } from "@/lib/auth0"
import { BOOKINGS_AUDIENCE } from "@/lib/api/auth-bookings"
import type { Booking, BookingWithDetails } from "@/lib/bookings"

const APP_BASE_URL =
  process.env.APP_BASE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")

export interface CreateBookingInput {
  hotelId: string
  roomId: string
  checkIn: string
  checkOut: string
  guests: number
  guestName: string
  guestEmail: string
}

async function callBookingsApi(
  path: string,
  init: { method: string; scope: string; headers?: Record<string, string>; body?: string },
): Promise<Response> {
  if (!auth0) throw new Error("Auth0 is not configured")

  const tokenSet = await auth0.getAccessToken({
    audience: BOOKINGS_AUDIENCE,
    scope: init.scope,
    refresh: true,
  })
  if (!tokenSet?.token) {
    throw new Error("Could not obtain access token from Auth0 session")
  }

  const url = new URL(path, APP_BASE_URL)
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${tokenSet.token}`)

  return fetch(url, { method: init.method, headers, body: init.body })
}

async function readJsonError(res: Response, fallback: string): Promise<never> {
  let message = `${res.status} ${res.statusText}`
  try {
    const body = (await res.json()) as { error?: string; error_description?: string }
    message = body.error_description || body.error || message
  } catch {
    /* body wasn't JSON */
  }
  throw new Error(`${fallback}: ${message}`)
}

export async function createBookingForCurrentUser(input: CreateBookingInput): Promise<Booking> {
  const res = await callBookingsApi("/api/bookings", {
    method: "POST",
    scope: "hotels:write",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(input),
  })
  if (!res.ok) return readJsonError(res, "Failed to create booking")
  const json = (await res.json()) as { booking: Booking }
  return json.booking
}

export async function listBookingsForCurrentUser(): Promise<BookingWithDetails[]> {
  const res = await callBookingsApi("/api/bookings", {
    method: "GET",
    scope: "hotels:read",
    headers: { Accept: "application/json" },
  })
  if (!res.ok) return readJsonError(res, "Failed to list bookings")
  const json = (await res.json()) as { bookings: BookingWithDetails[] }
  return json.bookings ?? []
}

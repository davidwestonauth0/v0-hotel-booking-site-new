import { NextResponse } from "next/server"
import { AccessTokenForConnectionError } from "@auth0/nextjs-auth0/errors"

import { auth0 } from "@/lib/auth0"
import { getBookingById, setBookingCalendarEventId } from "@/lib/bookings"

const CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"

// This runs outside any AI-tool-execution context, so it can't use
// getAccessTokenFromTokenVault() (which relies on the ambient context an
// agent tool call sets up). It calls the same underlying Token Vault
// primitive directly instead.
export async function POST(req: Request) {
  const session = await auth0?.getSession()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { booking_id } = (await req.json()) as { booking_id?: string }
  if (!booking_id) {
    return NextResponse.json({ error: "booking_id is required" }, { status: 400 })
  }

  const booking = await getBookingById(booking_id)
  if (!booking || booking.user_sub !== session.user.sub) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 })
  }

  let accessToken: string
  try {
    const result = await auth0!.getAccessTokenForConnection({ connection: "google-oauth2" })
    accessToken = result.token
  } catch (err) {
    if (err instanceof AccessTokenForConnectionError) {
      const connectUrl =
        // Only real Google scopes here: Connected Accounts forwards this list
      // straight to Google's consent screen, which rejects offline_access
      // (an Auth0/OIDC scope) and loops the connect prompt forever.
      `/auth/connect?connection=google-oauth2&scopes=${encodeURIComponent(CALENDAR_SCOPE)}` +
        `&returnTo=${encodeURIComponent("/bookings")}`
      return NextResponse.json({ connected: false, connect_url: connectUrl })
    }
    throw err
  }

  const response = await fetch(CALENDAR_EVENTS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      summary: `Stay at ${booking.hotels.name}`,
      description: `${booking.rooms.type} · ${booking.guests} guest(s) · Booking ${booking.id}`,
      start: { date: booking.check_in },
      end: { date: booking.check_out },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 60 * 12 }] },
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => "")
    return NextResponse.json(
      { error: `Google Calendar API error ${response.status}: ${errText || response.statusText}` },
      { status: 502 },
    )
  }

  const event = (await response.json()) as { id: string; htmlLink?: string }
  await setBookingCalendarEventId(booking.id, event.id)

  return NextResponse.json({ success: true, event_id: event.id, html_link: event.htmlLink })
}

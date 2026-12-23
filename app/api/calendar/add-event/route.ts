import { NextResponse } from "next/server"
import { AccessTokenForConnectionError } from "@auth0/nextjs-auth0/errors"

import { auth0 } from "@/lib/auth0"
import { listConnectedAccounts } from "@/lib/auth0-myaccount"
import { getBookingById, setBookingCalendarEventId } from "@/lib/bookings"

const CALENDAR_EVENTS_URL =
  "https://www.googleapis.com/calendar/v3/calendars/primary/events"
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"
// Match lib/auth0-ai.ts: include openid alongside the Google Calendar scope
// (never offline_access, which Google's consent screen rejects).
const CALENDAR_SCOPES = ["openid", CALENDAR_SCOPE]

function getSafeReturnTo(returnTo?: string): string {
  if (
    typeof returnTo === "string" &&
    returnTo.startsWith("/") &&
    !returnTo.startsWith("//")
  ) {
    return returnTo
  }
  return "/bookings"
}

function buildCalendarConnectUrl(returnTo: string): string {
  const params = new URLSearchParams({
    connection: "google-oauth2",
    returnTo,
  })
  for (const scope of CALENDAR_SCOPES) {
    params.append("scopes", scope)
  }
  return `/auth/connect?${params.toString()}`
}

// This runs outside any AI-tool-execution context, so it can't use
// getAccessTokenFromTokenVault() (which relies on the ambient context an
// agent tool call sets up). It calls the same underlying Token Vault
// primitive directly instead.
export async function POST(req: Request) {
  const session = await auth0?.getSession()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { booking_id, just_connected, return_to } = (await req.json()) as {
    booking_id?: string
    just_connected?: boolean
    return_to?: string
  }
  if (!booking_id) {
    return NextResponse.json(
      { error: "booking_id is required" },
      { status: 400 },
    )
  }

  const safeReturnTo = getSafeReturnTo(return_to)

  const booking = await getBookingById(booking_id)
  if (!booking || booking.user_sub !== session.user.sub) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 })
  }

  let accessToken: string
  try {
    const result = await auth0!.getAccessTokenForConnection({
      connection: "google-oauth2",
    })
    accessToken = result.token
  } catch (err) {
    if (err instanceof AccessTokenForConnectionError) {
      const errCode = err.code ?? ""
      const causeMsg =
        err.cause instanceof Error ? err.cause.message : String(err.cause ?? "")
      const detail = causeMsg || err.message || errCode || "Unknown error"

      console.error("[calendar/add-event] getAccessTokenForConnection failed:", {
        code: errCode,
        message: err.message,
        cause: err.cause,
      })

      // 1. Session lacks an Auth0 refresh token — /auth/connect cannot fix this
      if (
        errCode.toLowerCase().includes("missing_refresh_token") ||
        detail.toLowerCase().includes("refresh token")
      ) {
        return NextResponse.json(
          {
            error:
              "Your session needs a fresh sign-in before accessing Google Calendar.",
            code: "REAUTH_REQUIRED",
            reauth_url: `/auth/login?returnTo=${encodeURIComponent(safeReturnTo)}`,
          },
          { status: 401 },
        )
      }

      // 2. Verify whether google-oauth2 is already connected with calendar scope
      let alreadyConnectedWithScope = false
      let connectedAccountFound = false
      try {
        const accounts = await listConnectedAccounts("google-oauth2")
        const googleAccount = accounts.find(
          (a) => a.connection === "google-oauth2",
        )
        if (googleAccount) {
          connectedAccountFound = true
          alreadyConnectedWithScope =
            Array.isArray(googleAccount.scopes) &&
            googleAccount.scopes.includes(CALENDAR_SCOPE)
        }
      } catch (listErr) {
        console.warn(
          "[calendar/add-event] listConnectedAccounts check failed:",
          listErr,
        )
      }

      // Break the loop: account is already connected (or we just returned from /auth/connect)
      if (alreadyConnectedWithScope || (connectedAccountFound && just_connected)) {
        return NextResponse.json(
          {
            connected: true,
            code: errCode || "TOKEN_VAULT_EXCHANGE_FAILED",
            error: `Google account is already connected, but Token Vault failed to return a token (${errCode || "exchange_failed"}: ${detail}).`,
          },
          { status: 502 },
        )
      }

      // 3. Account is genuinely not connected (or missing the calendar.events scope)
      return NextResponse.json({
        connected: false,
        connect_url: buildCalendarConnectUrl(safeReturnTo),
        code: errCode,
      })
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
      reminders: {
        useDefault: false,
        overrides: [{ method: "popup", minutes: 60 * 12 }],
      },
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => "")
    return NextResponse.json(
      {
        error: `Google Calendar API error ${response.status}: ${errText || response.statusText}`,
      },
      { status: 502 },
    )
  }

  const event = (await response.json()) as { id: string; htmlLink?: string }
  await setBookingCalendarEventId(booking.id, event.id)

  return NextResponse.json({
    success: true,
    event_id: event.id,
    html_link: event.htmlLink,
  })
}

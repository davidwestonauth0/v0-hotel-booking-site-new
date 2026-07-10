import "server-only"
import { tool } from "ai"
import { z } from "zod"
import { TokenVaultError } from "@auth0/ai/interrupts"

import { getBookingById, setBookingCalendarEventId } from "@/lib/bookings"
import { getGoogleAccessToken, withCalendar } from "@/lib/auth0-ai"

const CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"

export const addBookingToCalendarTool = withCalendar(
  tool({
    description:
      "Add a confirmed hotel booking to the user's Google Calendar as an event spanning the stay. " +
      "Only use this after a booking has been made and the user has asked for it to be added to their calendar.",
    inputSchema: z.object({
      booking_id: z.string().describe("The booking UUID returned by book_hotel"),
    }),
    execute: async ({ booking_id }) => {
      const booking = await getBookingById(booking_id)
      if (!booking) {
        return { success: false, message: `Booking ${booking_id} not found.` }
      }

      const accessToken = await getGoogleAccessToken()

      const body = {
        summary: `Stay at ${booking.hotels.name}`,
        description: `${booking.rooms.type} · ${booking.guests} guest(s) · Booking ${booking.id}`,
        start: { date: booking.check_in },
        end: { date: booking.check_out },
        reminders: {
          useDefault: false,
          overrides: [{ method: "popup", minutes: 60 * 12 }],
        },
      }

      const response = await fetch(CALENDAR_EVENTS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })

      if (response.status === 401) {
        throw new TokenVaultError("Authorization required to access the Token Vault connection.")
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => "")
        throw new Error(`Google Calendar API error ${response.status}: ${errText || response.statusText}`)
      }

      const data = (await response.json()) as { id?: string; htmlLink?: string }

      if (data.id) {
        await setBookingCalendarEventId(booking.id, data.id)
      }

      return {
        success: true,
        event_id: data.id,
        html_link: data.htmlLink,
        message: `Added "${booking.hotels.name}" to the calendar from ${booking.check_in} to ${booking.check_out}.`,
      }
    },
  }),
)

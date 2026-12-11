"use server"

import { cookies } from "next/headers"
import { createBookingForCurrentUser, type CreateBookingInput } from "@/lib/api/bookings-client"
import { createBooking } from "@/lib/bookings"
import { setGuestProfileCookie, type GuestProfile } from "@/lib/guest-profile"

export type SubmitBookingResult =
  | { ok: true; booking_id: string }
  | { ok: false; needsLogin: true }
  | { ok: false; error: string }

/** Authenticated checkout — goes through the audience-protected /api/bookings. */
export async function submitBooking(input: CreateBookingInput): Promise<SubmitBookingResult> {
  try {
    const booking = await createBookingForCurrentUser(input)
    return { ok: true, booking_id: booking.id }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create booking"
    if (/authorization header must be|access token validation failed|could not obtain access token/i.test(message)) {
      return { ok: false, needsLogin: true }
    }
    return { ok: false, error: message }
  }
}

/**
 * Guest checkout — there's no Auth0 session to mint a Bookings-audience
 * token from, so this bypasses the HTTP API entirely and writes the booking
 * directly (userSub left null), mirroring the reference project's separate
 * guest-order path. Stamps the booking with a guest_session_id, stored in a
 * short-lived cookie, so it can be claimed later if the guest registers a
 * passkey (see GuestPasskeyPromotion / /api/bookings/claim-guest).
 */
export async function submitGuestBooking(input: CreateBookingInput): Promise<SubmitBookingResult> {
  try {
    const guestSessionId = crypto.randomUUID()
    const booking = await createBooking({
      hotelId: input.hotelId,
      roomId: input.roomId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.guests,
      guestName: input.guestName,
      guestEmail: input.guestEmail,
      guestSessionId,
    })

    const jar = await cookies()
    jar.set("guest_sid", guestSessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 3600,
      path: "/",
    })

    return { ok: true, booking_id: booking.id }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create booking" }
  }
}

/**
 * Stashes the guest's checkout details in a short-lived httpOnly cookie so a
 * later passkey/OTP sign-up can write them to the new Auth0 profile before the
 * session is established (see lib/guest-profile.ts).
 */
export async function saveGuestProfile(profile: GuestProfile): Promise<void> {
  if (!profile.firstName && !profile.street && !profile.postcode && !profile.phone) return
  await setGuestProfileCookie(profile)
}

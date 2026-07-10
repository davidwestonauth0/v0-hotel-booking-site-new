import { NextResponse } from "next/server"

import { tryVerifyBookingsAccess, requireScope, BookingsAuthError } from "@/lib/api/auth-bookings"
import { createBooking, getBookingsForUser } from "@/lib/bookings"

export async function GET(req: Request) {
  const access = await tryVerifyBookingsAccess(req)
  if (access instanceof Response) return access

  try {
    requireScope(access, "hotels:read")
  } catch (err) {
    if (err instanceof BookingsAuthError) return err.toResponse()
    throw err
  }

  const bookings = await getBookingsForUser(access.sub)
  return NextResponse.json({ bookings })
}

export async function POST(req: Request) {
  const access = await tryVerifyBookingsAccess(req)
  if (access instanceof Response) return access

  try {
    requireScope(access, "hotels:write")
  } catch (err) {
    if (err instanceof BookingsAuthError) return err.toResponse()
    throw err
  }

  const body = (await req.json()) as {
    hotelId: string
    roomId: string
    checkIn: string
    checkOut: string
    guests: number
    guestName: string
    guestEmail: string
  }

  try {
    const booking = await createBooking({
      hotelId: body.hotelId,
      roomId: body.roomId,
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      guests: body.guests,
      guestName: body.guestName,
      guestEmail: body.guestEmail,
      userSub: access.sub,
    })

    return NextResponse.json({ booking })
  } catch (error) {
    console.error("POST /api/bookings failed:", error)
    return NextResponse.json({ error: error instanceof Error ? error.message : "Booking failed" }, { status: 400 })
  }
}

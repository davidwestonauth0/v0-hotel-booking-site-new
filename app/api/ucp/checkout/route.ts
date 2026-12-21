import { NextResponse } from "next/server"
import { verifyUcpRequest } from "@/lib/ucp/auth"
import { ucpCorsHeaders } from "@/lib/ucp/config"
import { ucpCreateBooking, type UcpCreateBookingInput } from "@/lib/ucp/bookings-client"
import { createBooking } from "@/lib/bookings"

export async function POST(request: Request) {
  const verified = await verifyUcpRequest(request, ["dev.ucp.shopping.checkout:manage"])
  if (!verified.ok) return verified.response

  let body: UcpCreateBookingInput
  try {
    body = (await request.json()) as UcpCreateBookingInput
  } catch {
    return NextResponse.json(
      { error: "invalid_request", message: "Invalid JSON body" },
      { status: 400, headers: ucpCorsHeaders },
    )
  }

  if (!body.hotelId || !body.roomId || !body.checkIn || !body.checkOut) {
    return NextResponse.json(
      { error: "invalid_request", message: "hotelId, roomId, checkIn, and checkOut are required" },
      { status: 400, headers: ucpCorsHeaders },
    )
  }

  const bookingPayload: UcpCreateBookingInput = {
    hotelId: body.hotelId,
    roomId: body.roomId,
    checkIn: body.checkIn,
    checkOut: body.checkOut,
    guests: Number(body.guests) || 2,
    guestName: body.guestName || "Alex Morgan",
    guestEmail: body.guestEmail || "guest.traveler@example.com",
  }

  // Guest M2M booking path (client_credentials grant)
  if (verified.access.isGuestM2M) {
    try {
      const booking = await createBooking({ ...bookingPayload, userSub: null })
      return NextResponse.json({ data: booking, mode: "guest" }, { status: 201, headers: ucpCorsHeaders })
    } catch (err) {
      return NextResponse.json(
        { error: "checkout_error", message: err instanceof Error ? err.message : "Guest booking failed" },
        { status: 500, headers: ucpCorsHeaders },
      )
    }
  }

  // Linked shopper booking path (OBO Token Exchange -> /api/bookings)
  try {
    const booking = await ucpCreateBooking(verified.access.rawToken, bookingPayload)
    return NextResponse.json({ data: booking, mode: "shopper" }, { status: 201, headers: ucpCorsHeaders })
  } catch (err) {
    return NextResponse.json(
      { error: "upstream_error", message: err instanceof Error ? err.message : "Booking failed" },
      { status: 502, headers: ucpCorsHeaders },
    )
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: ucpCorsHeaders })
}

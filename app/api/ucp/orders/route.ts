import { NextResponse } from "next/server"
import { verifyUcpRequest } from "@/lib/ucp/auth"
import { ucpCorsHeaders } from "@/lib/ucp/config"
import { ucpListBookings } from "@/lib/ucp/bookings-client"

export async function GET(request: Request) {
  const verified = await verifyUcpRequest(request, ["dev.ucp.shopping.order:read"])
  if (!verified.ok) return verified.response

  if (verified.access.isGuestM2M) {
    return NextResponse.json(
      { error: "forbidden", message: "Guest M2M tokens cannot list shopper bookings. Link a user account first." },
      { status: 403, headers: ucpCorsHeaders },
    )
  }

  try {
    const bookings = await ucpListBookings(verified.access.rawToken)
    return NextResponse.json({ data: bookings }, { headers: ucpCorsHeaders })
  } catch (err) {
    return NextResponse.json(
      { error: "upstream_error", message: err instanceof Error ? err.message : "Failed to load bookings" },
      { status: 502, headers: ucpCorsHeaders },
    )
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: ucpCorsHeaders })
}

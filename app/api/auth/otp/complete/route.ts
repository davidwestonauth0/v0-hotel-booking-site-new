import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { verifyOtpAndBridgeSession, OtpSignupError } from "@/lib/auth0-otp-signup"
import { syncGuestProfileToAuth0 } from "@/lib/guest-profile"

export async function POST(request: NextRequest) {
  let body: { auth_session?: string; otp?: string; return_to?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  if (!body.auth_session || !body.otp) {
    return NextResponse.json({ error: "auth_session and otp are required" }, { status: 400 })
  }

  const jar = await cookies()
  const guestSid = jar.get("guest_sid")?.value
  const claimUrl = guestSid
    ? `/api/bookings/claim-guest?sid=${guestSid}`
    : "/api/bookings/claim-guest"

  try {
    const redirect_url = await verifyOtpAndBridgeSession({
      authSession: body.auth_session,
      otp: body.otp,
      returnTo: body.return_to ?? claimUrl,
      onVerified: syncGuestProfileToAuth0,
    })
    return NextResponse.json({ redirect_url })
  } catch (err) {
    const status = err instanceof OtpSignupError && err.status ? err.status : 500
    const message = err instanceof Error ? err.message : "Failed to verify OTP"
    return NextResponse.json({ error: message }, { status })
  }
}

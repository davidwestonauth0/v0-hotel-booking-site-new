import { type NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { auth0 } from "@/lib/auth0"
import { claimGuestBookings } from "@/lib/bookings"

// Called after the native-to-web SSO redirect establishes a session. Links
// any pending guest bookings to the newly authenticated user.
export async function GET(request: NextRequest) {
  if (!auth0) {
    return NextResponse.redirect(new URL("/", request.nextUrl.origin))
  }

  const session = await auth0.getSession()
  if (!session?.user) {
    return NextResponse.redirect(new URL("/auth/login?returnTo=/api/bookings/claim-guest", request.nextUrl.origin))
  }

  const jar = await cookies()
  // sid in the URL is the correlation ID threaded through the Auth0 redirect;
  // fall back to the cookie in case the URL param was not set.
  const guestSid = request.nextUrl.searchParams.get("sid") ?? jar.get("guest_sid")?.value

  if (guestSid) {
    jar.delete("guest_sid")
    try {
      await claimGuestBookings(guestSid, session.user.sub as string)
    } catch (err) {
      console.error("[claim-guest] failed to claim bookings:", err)
    }
  }

  return NextResponse.redirect(new URL("/bookings?guest_claimed=1", request.nextUrl.origin))
}

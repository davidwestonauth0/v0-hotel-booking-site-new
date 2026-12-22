import { cookies } from "next/headers"
import { auth0 } from "@/lib/auth0"
import { Header } from "@/components/header"
import { CheckoutForm, type PendingBookingDetails } from "@/components/checkout-form"

const PENDING_BOOKING_COOKIE = "hotelzero_pending_booking"

function parsePendingBookingCookie(raw: string | undefined): PendingBookingDetails | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as PendingBookingDetails
    if (parsed && typeof parsed.hotelId === "string" && typeof parsed.roomId === "string") {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export default async function CheckoutPage() {
  let session = null
  try {
    session = await auth0?.getSession()
  } catch {
    session = null
  }

  let isPoppyAgent = false
  try {
    const poppy = auth0 ? await auth0.poppy.getContext() : null
    isPoppyAgent = poppy?.kind === "agent"
  } catch {
    isPoppyAgent = false
  }

  const cookieStore = await cookies()
  const initialBookingDetails = parsePendingBookingCookie(
    cookieStore.get(PENDING_BOOKING_COOKIE)?.value,
  )

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <CheckoutForm
          initialBookingDetails={initialBookingDetails}
          user={session?.user ?? null}
          isPoppyAgent={isPoppyAgent}
        />
      </main>
    </div>
  )
}

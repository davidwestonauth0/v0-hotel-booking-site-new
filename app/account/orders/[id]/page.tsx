import Link from "next/link"
import { CheckCircle2 } from "lucide-react"
import { Header } from "@/components/header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { auth0 } from "@/lib/auth0"
import { getBookingById } from "@/lib/bookings"

export const metadata = {
  title: "Order placed",
}

interface AccountOrderDetailPageProps {
  params: Promise<{ id: string }>
}

/** Order confirmation page for Poppy agent bookings (`/account/orders/<id>`). */
export default async function AccountOrderDetailPage({
  params,
}: AccountOrderDetailPageProps) {
  const { id } = await params
  const bookingId = decodeURIComponent(id)

  let session = null
  try {
    session = await auth0?.getSession()
  } catch {
    session = null
  }

  const rawBooking = session?.user?.sub ? await getBookingById(bookingId) : null
  const booking =
    rawBooking && rawBooking.user_sub === session?.user?.sub ? rawBooking : null

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-16 max-w-xl text-center">
        <div className="mb-6 flex justify-center">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center">
            <CheckCircle2 className="w-12 h-12 text-primary" />
          </div>
        </div>

        <h1 className="text-3xl font-bold text-foreground mb-3">
          {booking ? "Order placed" : "Order not found"}
        </h1>

        <p className="text-muted-foreground mb-8">
          {booking
            ? "Thanks. Your order is confirmed."
            : "There is no booking with that reference on this account."}
        </p>

        {booking && (
          <Card className="p-6 text-left mb-8 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Booking ID</span>
              <span className="font-semibold">{booking.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Hotel</span>
              <span className="font-semibold">{booking.hotels?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Room</span>
              <span className="font-semibold">{booking.rooms?.type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Dates</span>
              <span className="font-semibold">
                {booking.check_in} → {booking.check_out}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <span className="font-semibold capitalize">{booking.status || "confirmed"}</span>
            </div>
            <div className="border-t pt-3 flex justify-between text-base font-bold text-primary">
              <span>Total</span>
              <span>£{booking.total_price.toFixed(2)}</span>
            </div>
          </Card>
        )}

        <div className="flex gap-4 justify-center">
          <Link href="/">
            <Button variant="outline" size="lg">
              Back to Home
            </Button>
          </Link>
          <a href="/bookings">
            <Button size="lg">View My Bookings</Button>
          </a>
        </div>
      </main>
    </div>
  )
}

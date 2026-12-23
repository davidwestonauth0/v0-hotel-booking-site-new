"use client"

import { useEffect, useState, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useSessionUser as useUser } from "@/components/session-user-provider"
import Link from "next/link"
import { Header } from "@/components/header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CheckCircle2 } from "lucide-react"
import { GuestPasskeyPromotion } from "@/components/guest-passkey-promotion"
import { AddToCalendarButton } from "@/components/add-to-calendar-button"

function ConfirmationContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useUser()
  const [booking, setBooking] = useState<any>(null)
  const bookingId = searchParams.get("id")

  useEffect(() => {
    const completedBooking = sessionStorage.getItem("completedBooking")
    if (!completedBooking) {
      router.push("/")
      return
    }
    setBooking(JSON.parse(completedBooking))
  }, [router])

  if (!booking) {
    return null
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-16">
        <div className="max-w-2xl mx-auto text-center">
          <div className="mb-6 flex justify-center">
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-12 h-12 text-primary" />
            </div>
          </div>

          <h1 className="text-4xl font-bold text-foreground mb-4">Booking Confirmed!</h1>
          <p className="text-lg text-muted-foreground mb-8">Your reservation has been successfully completed</p>

          <Card className="p-8 text-left mb-8">
            <h2 className="text-xl font-bold text-foreground mb-4">Booking Details</h2>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Booking ID</span>
                <span className="font-semibold">{bookingId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hotel</span>
                <span className="font-semibold">{booking.hotelName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Room</span>
                <span className="font-semibold">{booking.roomType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Guest</span>
                <span className="font-semibold">
                  {booking.firstName} {booking.lastName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Email</span>
                <span className="font-semibold">{booking.email}</span>
              </div>
              <div className="border-t pt-3 flex justify-between text-lg">
                <span className="font-bold">Total Paid</span>
                <span className="font-bold text-primary">£{booking.price}</span>
              </div>
            </div>
          </Card>

          {!user && booking.isGuest && (
            <GuestPasskeyPromotion
              email={booking.email}
              name={`${booking.firstName} ${booking.lastName}`.trim()}
              bookingId={bookingId ?? ""}
            />
          )}

          <div className="flex flex-wrap gap-4 justify-center items-start">
            <Link href="/">
              <Button variant="outline" size="lg">
                Back to Home
              </Button>
            </Link>
            {user && bookingId && (
              <AddToCalendarButton
                bookingId={bookingId}
                alreadyAdded={Boolean(booking.calendarEventId)}
                size="lg"
                returnTo={`/booking-confirmation?id=${encodeURIComponent(bookingId)}`}
              />
            )}
            {user && (
              <a href="/bookings">
                <Button size="lg">View My Bookings</Button>
              </a>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default function BookingConfirmationPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ConfirmationContent />
    </Suspense>
  )
}

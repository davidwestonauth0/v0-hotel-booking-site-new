"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useSessionUser as useUser } from "@/components/session-user-provider"
import { Header } from "@/components/header"
import { CheckoutForm } from "@/components/checkout-form"

export default function CheckoutPage() {
  const router = useRouter()
  const { user, error, isLoading } = useUser();

  const [bookingDetails, setBookingDetails] = useState<any>(null)

  useEffect(() => {
    const booking = sessionStorage.getItem("pendingBooking")
    if (!booking) {
      router.push("/")
      return
    }
    setBookingDetails(JSON.parse(booking))
  }, [router])

  if (!bookingDetails) {
    return null
  }


  if (isLoading) return <div>Loading...</div>;
//   if (error) return <div>Error: {error.message}</div>;
//   if (!user) return <div>Not logged in</div>;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <CheckoutForm bookingDetails={bookingDetails} user={user} />
      </main>
    </div>
  )
}

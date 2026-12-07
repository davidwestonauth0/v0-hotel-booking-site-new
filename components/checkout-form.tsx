"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { submitBooking, submitGuestBooking } from "@/app/checkout/actions"

interface CheckoutFormProps {
  bookingDetails: {
    hotelId: string
    hotelName: string
    roomId: string
    roomType: string
    price: number
    checkIn: string
    checkOut: string
    guests: string
  }
  user: any
}

function formatInitialAddress(raw: unknown): string {
  if (!raw) return ""
  if (typeof raw === "string") return raw
  if (typeof raw === "object") {
    return Object.values(raw as Record<string, unknown>)
      .filter((v) => typeof v === "string" && v.trim().length > 0)
      .join(", ")
  }
  return ""
}

export function CheckoutForm({ bookingDetails, user }: CheckoutFormProps) {
  const router = useRouter()
  const [formData, setFormData] = useState({
    firstName: user?.given_name || "",
    lastName: user?.family_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    address: formatInitialAddress(user?.home_address),
  })
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [isGuest] = useState(!user)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const input = {
        hotelId: bookingDetails.hotelId,
        roomId: bookingDetails.roomId,
        checkIn: bookingDetails.checkIn,
        checkOut: bookingDetails.checkOut,
        guests: Number(bookingDetails.guests) || 1,
        guestName: `${formData.firstName} ${formData.lastName}`.trim(),
        guestEmail: formData.email,
      }

      const result = isGuest ? await submitGuestBooking(input) : await submitBooking(input)
      if (!result.ok) {
        if ("needsLogin" in result) {
          throw new Error("Your session has expired. Please sign in again.")
        }
        throw new Error(result.error)
      }

      const bookingId = result.booking_id

      sessionStorage.setItem(
        "completedBooking",
        JSON.stringify({
          ...bookingDetails,
          ...formData,
          bookingId,
          isGuest,
        }),
      )
      sessionStorage.removeItem("pendingBooking")

      if (!isGuest) {
        const returnTo = `/booking-confirmation?id=${bookingId}`
        window.location.href =
          "/auth/login?scope=confirm:booking openid profile email offline_access hotels:read hotels:write&returnTo=" +
          encodeURIComponent(returnTo)
      } else {
        router.push(`/booking-confirmation?id=${bookingId}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-foreground mb-8">Complete Your Booking</h1>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
          {!user && <GuestLoginPrompt initialEmail={formData.email} returnTo="/checkout" />}

          <Card className="p-6">
            <h2 className="text-xl font-bold text-foreground mb-4">Guest Information</h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  disabled={!!user}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Address</Label>
                <Input
                  id="address"
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  required
                />
              </div>

              {isGuest && (
                <div className="bg-secondary p-4 rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    💡 Booking as a guest? You&apos;ll have the option to create an account after
                    completing your reservation to manage your bookings.
                  </p>
                </div>
              )}

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button type="submit" size="lg" className="w-full font-semibold" disabled={isSubmitting}>
                {isSubmitting ? "Booking..." : "Complete Booking"}
              </Button>
            </form>
          </Card>
        </div>

        <div>
          <Card className="p-6 sticky top-4">
            <h3 className="text-xl font-bold text-foreground mb-4">Booking Summary</h3>

            <div className="space-y-3 mb-6">
              <div>
                <div className="text-sm text-muted-foreground">Hotel</div>
                <div className="font-semibold">{bookingDetails.hotelName}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Room Type</div>
                <div className="font-semibold">{bookingDetails.roomType}</div>
              </div>
            </div>

            <div className="border-t pt-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold">£{bookingDetails.price}</span>
              </div>
              <div className="flex justify-between items-center text-lg font-bold text-primary">
                <span>Total</span>
                <span>£{bookingDetails.price}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

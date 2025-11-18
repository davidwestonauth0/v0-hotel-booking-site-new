"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface CheckoutFormProps {
  bookingDetails: {
    hotelName: string
    roomType: string
    price: number
  }
  user: any
}

export function CheckoutForm({ bookingDetails, user }: CheckoutFormProps) {
      console.log(user);

  const router = useRouter()
  const [formData, setFormData] = useState({
    firstName: user?.given_name || "",
    lastName: user?.family_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    address: user?.home_address || "",
  })

  const [isGuest, setIsGuest] = useState(!user)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Simulate booking creation
    const bookingId = Math.random().toString(36).substring(7)

    // Store booking info
    sessionStorage.setItem(
      "completedBooking",
      JSON.stringify({
        ...bookingDetails,
        ...formData,
        bookingId,
        isGuest,
      }),
    )

    // Clear pending booking
    sessionStorage.removeItem("pendingBooking")

    // Redirect to confirmation
        if (!isGuest) {
        var returnTo = `/booking-confirmation?id=${bookingId}`;
        window.location.href = "/auth/login?scope=confirm:booking openid profile email&returnTo=" + encodeURIComponent(returnTo);
        } else {
            router.push(`/booking-confirmation?id=${bookingId}`)
        }

  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-foreground mb-8">Complete Your Booking</h1>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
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
                    id="phone"
                    type="tel"
                    value={Object.values(formData.address)}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    required
                  />
                </div>

              {isGuest && (
                <div className="bg-secondary p-4 rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    💡 Booking as a guest? You'll have the option to create an account after completing your reservation
                    to manage your bookings.
                  </p>
                </div>
              )}

              <Button type="submit" size="lg" className="w-full font-semibold">
                Complete Booking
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

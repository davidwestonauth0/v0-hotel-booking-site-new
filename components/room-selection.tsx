"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSessionUser as useUser } from "@/components/session-user-provider"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Users, Check } from "lucide-react"
import { syncAnonymousSession } from "@/lib/anon-session-client"

const PENDING_BOOKING_COOKIE = "hotelzero_pending_booking"

interface Room {
  id: string
  type: string
  price: number
  capacity: number
  available_count: number
}

interface RoomSelectionProps {
  hotel: {
    id: string
    name: string
    rooms: Room[]
  }
  checkIn?: string
  checkOut?: string
  guests?: string
}

export function RoomSelection({ hotel, checkIn, checkOut, guests }: RoomSelectionProps) {
  const router = useRouter()
  const { user, isPoppyAgent } = useUser()
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const isGuest = !user
  const [dateError, setDateError] = useState<string | null>(null)

  const hasValidDates = Boolean(checkIn && checkOut && new Date(checkOut) > new Date(checkIn))

  const handleBookNow = (room: Room) => {
    if (!hasValidDates) {
      setDateError("Please select a check-in and check-out date before booking.")
      return
    }
    setDateError(null)
    setSelectedRoom(room)
    const pendingBooking = JSON.stringify({
      hotelId: hotel.id,
      hotelName: hotel.name,
      roomId: room.id,
      roomType: room.type,
      price: room.price,
      checkIn: checkIn || "",
      checkOut: checkOut || "",
      guests: guests || "2",
    })
    sessionStorage.setItem("pendingBooking", pendingBooking)
    document.cookie = `${PENDING_BOOKING_COOKIE}=${encodeURIComponent(pendingBooking)}; path=/; max-age=3600; SameSite=Lax`

    // Mirror the same booking intent into the guest's Auth0 anonymous session
    // metadata, so it's available for personalization at signup/login.
    if (isGuest) {
      syncAnonymousSession({ pendingBooking })
    }

    // Poppy agent sessions cannot complete interactive /auth/login redirects —
    // navigate straight to /checkout instead.
    if (!isGuest && !isPoppyAgent) {
      const returnTo = "/checkout"
      window.location.href =
        "/auth/login?scope=make_booking openid profile email offline_access hotels:read hotels:write&returnTo=" +
        encodeURIComponent(returnTo)
    } else {
      router.push("/checkout")
    }
  }

  return (
    <section className="container mx-auto px-4 py-8 border-t">
      <h2 className="text-3xl font-bold text-foreground mb-6">Select Your Room</h2>

      {dateError && <p className="text-sm text-destructive mb-4">{dateError}</p>}

      <div className="space-y-4">
        {hotel.rooms.map((room) => (
          <Card key={room.id} className="p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex-1">
                <h3 className="text-xl font-bold text-foreground mb-2">{room.type}</h3>
                <div className="flex items-center gap-4 text-muted-foreground mb-3">
                  <div className="flex items-center gap-1">
                    <Users className="w-4 h-4" />
                    <span className="text-sm">Up to {room.capacity} guests</span>
                  </div>
                  <span className="text-sm">{room.available_count} rooms available</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-primary" />
                    <span>Free Wifi</span>
                  </div>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-primary" />
                    <span>Breakfast included</span>
                  </div>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-primary" />
                    <span>Free cancellation</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-sm text-muted-foreground">Per night</div>
                  <div className="text-3xl font-bold text-primary">£{room.price}</div>
                </div>
                <Button size="lg" onClick={() => handleBookNow(room)} className="font-semibold">
                  Book Now
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}

"use client"

import { useUser } from "@auth0/nextjs-auth0"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Calendar, MapPin, Users, Hotel, ArrowRight } from "lucide-react"

export default function BookingsPage() {
  const { user, isLoading } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/auth/login")
    }
  }, [user, isLoading, router])

  // Mock bookings data - in production this would come from a database
  const bookings = [
    {
      id: "BK001",
      hotelId: "premier-inn-london",
      hotelName: "Premier Inn London",
      location: "Westminster, London",
      image: "/luxury-hotel-london-savoy.jpg",
      checkIn: "2024-03-20",
      checkOut: "2024-03-23",
      guests: 2,
      roomType: "Double Room",
      totalPrice: 420,
      status: "upcoming",
    },
    {
      id: "BK002",
      hotelId: "travelodge-manchester",
      hotelName: "Travelodge Manchester",
      location: "City Centre, Manchester",
      image: "/premier-inn-manchester-hotel.jpg",
      checkIn: "2024-02-15",
      checkOut: "2024-02-17",
      guests: 1,
      roomType: "Single Room",
      totalPrice: 180,
      status: "completed",
    },
  ]

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-12">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
            <p className="mt-4 text-muted-foreground">Loading your bookings...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-foreground mb-2">My Bookings</h1>
            <p className="text-muted-foreground">View and manage your hotel reservations</p>
          </div>

          {bookings.length === 0 ? (
            <Card>
              <CardContent className="py-12">
                <div className="text-center">
                  <Hotel className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-xl font-semibold mb-2">No bookings yet</h3>
                  <p className="text-muted-foreground mb-6">Start planning your next adventure</p>
                  <Link href="/search">
                    <Button>
                      Search Hotels
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {bookings.map((booking) => (
                <Card key={booking.id} className="overflow-hidden">
                  <div className="flex flex-col md:flex-row">
                    <div className="md:w-1/3 h-48 md:h-auto relative">
                      <img
                        src={booking.image || "/placeholder.svg"}
                        alt={booking.hotelName}
                        className="w-full h-full object-cover"
                      />
                      <Badge
                        className="absolute top-4 right-4"
                        variant={booking.status === "upcoming" ? "default" : "secondary"}
                      >
                        {booking.status === "upcoming" ? "Upcoming" : "Completed"}
                      </Badge>
                    </div>

                    <div className="flex-1 p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <h3 className="text-xl font-semibold text-foreground mb-1">{booking.hotelName}</h3>
                          <div className="flex items-center gap-1 text-muted-foreground text-sm">
                            <MapPin className="w-4 h-4" />
                            <span>{booking.location}</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm text-muted-foreground">Booking ID</p>
                          <p className="font-mono font-semibold">{booking.id}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                        <div className="flex items-center gap-2 text-sm">
                          <Calendar className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-muted-foreground">Check-in</p>
                            <p className="font-semibold">
                              {new Date(booking.checkIn).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-sm">
                          <Calendar className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-muted-foreground">Check-out</p>
                            <p className="font-semibold">
                              {new Date(booking.checkOut).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-sm">
                          <Users className="w-4 h-4 text-primary" />
                          <div>
                            <p className="text-muted-foreground">Guests</p>
                            <p className="font-semibold">{booking.guests}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-4 border-t">
                        <div>
                          <p className="text-sm text-muted-foreground">{booking.roomType}</p>
                          <p className="text-2xl font-bold text-primary">£{booking.totalPrice}</p>
                        </div>
                        <Link href={`/hotels/${booking.hotelId}`}>
                          <Button variant="outline">View Hotel</Button>
                        </Link>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

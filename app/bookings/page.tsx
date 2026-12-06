import { redirect } from "next/navigation"
import Link from "next/link"
import { Header } from "@/components/header"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Calendar, MapPin, Users, Hotel, ArrowRight } from "lucide-react"
import {
  auth0,
  BOOKINGS_AUDIENCE,
  STEPUP_SCOPE,
  sessionHasScope,
  buildStepUpUrl,
} from "@/lib/auth0"
import { listBookingsForCurrentUser } from "@/lib/api/bookings-client"
import { AddToCalendarButton } from "@/components/add-to-calendar-button"

export default async function BookingsPage() {
  const session = await auth0?.getSession()
  if (!session?.user) {
    redirect("/auth/login?returnTo=/bookings")
  }

  // Skip interactive step-up on delegated/impersonated sessions (Auth0 rejects
  // interactive prompts on impersonated sessions).
  const actingAs = (session.user as { act?: { sub?: string } }).act
  const hasStepUpScope = await sessionHasScope(
    STEPUP_SCOPE,
    BOOKINGS_AUDIENCE || undefined,
  )
  if (!hasStepUpScope && !actingAs) {
    redirect(buildStepUpUrl("/bookings"))
  }

  const bookings = await listBookingsForCurrentUser()
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="min-h-screen bg-background">
      <Header />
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
              {bookings.map((booking) => {
                const status = booking.check_out < today ? "completed" : "upcoming"
                return (
                  <Card key={booking.id} className="overflow-hidden">
                    <div className="flex flex-col md:flex-row">
                      <div className="md:w-1/3 h-48 md:h-auto relative">
                        <img
                          src={booking.hotels.image_url || "/placeholder.svg"}
                          alt={booking.hotels.name}
                          className="w-full h-full object-cover"
                        />
                        <Badge
                          className="absolute top-4 right-4"
                          variant={status === "upcoming" ? "default" : "secondary"}
                        >
                          {status === "upcoming" ? "Upcoming" : "Completed"}
                        </Badge>
                      </div>

                      <div className="flex-1 p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div>
                            <h3 className="text-xl font-semibold text-foreground mb-1">
                              {booking.hotels.name}
                            </h3>
                            <div className="flex items-center gap-1 text-muted-foreground text-sm">
                              <MapPin className="w-4 h-4" />
                              <span>{booking.hotels.location}</span>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-muted-foreground">Booking ID</p>
                            <p className="font-mono font-semibold text-xs">
                              {booking.id.slice(0, 8)}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                          <div className="flex items-center gap-2 text-sm">
                            <Calendar className="w-4 h-4 text-primary" />
                            <div>
                              <p className="text-muted-foreground">Check-in</p>
                              <p className="font-semibold">
                                {new Date(booking.check_in).toLocaleDateString("en-GB", {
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
                                {new Date(booking.check_out).toLocaleDateString("en-GB", {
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
                            <p className="text-sm text-muted-foreground">{booking.rooms.type}</p>
                            <p className="text-2xl font-bold text-primary">
                              £{booking.total_price}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <AddToCalendarButton
                              bookingId={booking.id}
                              alreadyAdded={!!booking.calendar_event_id}
                            />
                            <Link href={`/hotels/${booking.hotel_id}`}>
                              <Button variant="outline">View Hotel</Button>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

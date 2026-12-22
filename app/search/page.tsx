import Link from "next/link"
import { Header } from "@/components/header"
import { SearchBar } from "@/components/search-bar"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MapPin, Star } from "lucide-react"
import { searchHotels } from "@/lib/hotels"
import { RecordBrowsingCity } from "@/components/record-browsing-city"

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    destination?: string
    q?: string
    search?: string
    checkIn?: string
    checkOut?: string
    guests?: string
  }>
}) {
  const params = await searchParams
  const destination = (params.destination ?? params.q ?? params.search)?.trim() || undefined
  const { checkIn, checkOut, guests } = params

  const hotels = await searchHotels({
    location: destination,
    guests: guests ? Number(guests) : undefined,
  })

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <RecordBrowsingCity city={destination} />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <SearchBar
            initialDestination={destination ?? ""}
            initialCheckIn={checkIn ?? ""}
            initialCheckOut={checkOut ?? ""}
            initialGuests={guests ?? "2"}
          />
        </div>

        {checkIn && checkOut && (
          <div className="mb-6 p-4 bg-card rounded-lg border">
            <p className="text-sm text-muted-foreground">
              Showing results for{" "}
              <span className="font-semibold text-foreground">{checkIn}</span> to{" "}
              <span className="font-semibold text-foreground">{checkOut}</span> ·{" "}
              {guests || "2"} guests
            </p>
          </div>
        )}

        <h1 className="text-3xl font-bold text-foreground mb-6">
          {hotels.length} Hotel{hotels.length === 1 ? "" : "s"} Available
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {hotels.map((hotel) => (
            <Card key={hotel.id} className="overflow-hidden hover:shadow-lg transition-shadow">
              <img
                src={hotel.image_url || "/placeholder.svg"}
                alt={hotel.name}
                className="w-full h-48 object-cover"
              />
              <div className="p-4">
                <h3 className="text-xl font-bold text-foreground mb-2">{hotel.name}</h3>
                <div className="flex items-center gap-2 text-muted-foreground mb-3">
                  <MapPin className="w-4 h-4" />
                  <span className="text-sm">{hotel.location}</span>
                </div>
                <div className="flex items-center gap-2 mb-4">
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-primary text-primary" />
                    <span className="font-semibold text-foreground">{hotel.rating}</span>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    ({hotel.reviews_count} reviews)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm text-muted-foreground">From </span>
                    <span className="text-2xl font-bold text-primary">£{hotel.priceFrom}</span>
                    <span className="text-sm text-muted-foreground">/night</span>
                  </div>
                  <Link
                    href={`/hotels/${hotel.id}?checkIn=${checkIn || ""}&checkOut=${checkOut || ""}&guests=${guests || "2"}`}
                  >
                    <Button>View Rooms</Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {hotels.length === 0 && (
          <p className="text-center text-muted-foreground py-12">
            No hotels matched your search — try different dates or a broader destination.
          </p>
        )}
      </main>
    </div>
  )
}

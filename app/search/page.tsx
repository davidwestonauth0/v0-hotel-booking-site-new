"use client"

import { useSearchParams } from "next/navigation"
import { Header } from "@/components/header"
import { SearchBar } from "@/components/search-bar"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MapPin, Star } from "lucide-react"

const hotels = [
  {
    id: 1,
    name: "The Savoy London",
    location: "London, England",
    rating: 4.8,
    reviews: 284,
    priceFrom: 350,
    image: "/luxury-hotel-london-savoy.jpg",
  },
  {
    id: 2,
    name: "Premier Inn Manchester",
    location: "Manchester, England",
    rating: 4.5,
    reviews: 156,
    priceFrom: 120,
    image: "/premier-inn-manchester-hotel.jpg",
  },
  {
    id: 3,
    name: "Edinburgh Grand Hotel",
    location: "Edinburgh, Scotland",
    rating: 4.7,
    reviews: 203,
    priceFrom: 180,
    image: "/grand-hotel-edinburgh-scotland.jpg",
  },
]

export default function SearchPage() {
  const searchParams = useSearchParams()
  const checkIn = searchParams.get("checkIn")
  const checkOut = searchParams.get("checkOut")
  const guests = searchParams.get("guests")

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <SearchBar />
        </div>

        {checkIn && checkOut && (
          <div className="mb-6 p-4 bg-card rounded-lg border">
            <p className="text-sm text-muted-foreground">
              Showing results for <span className="font-semibold text-foreground">{checkIn}</span> to{" "}
              <span className="font-semibold text-foreground">{checkOut}</span> • {guests || "2"} guests
            </p>
          </div>
        )}

        <h1 className="text-3xl font-bold text-foreground mb-6">Available Hotels</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {hotels.map((hotel) => (
            <Card key={hotel.id} className="overflow-hidden hover:shadow-lg transition-shadow">
              <img src={hotel.image || "/placeholder.svg"} alt={hotel.name} className="w-full h-48 object-cover" />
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
                  <span className="text-sm text-muted-foreground">({hotel.reviews} reviews)</span>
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
      </main>
    </div>
  )
}

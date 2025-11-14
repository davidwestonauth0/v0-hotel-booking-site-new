import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Star, MapPin, Wifi, Coffee, Utensils } from "lucide-react"

const hotels = [
  {
    id: 1,
    name: "The Savoy London",
    location: "London, England",
    rating: 4.8,
    reviews: 284,
    price: 350,
    image: "/luxury-hotel-room-london.jpg",
    amenities: ["Wifi", "Restaurant", "Spa"],
  },
  {
    id: 2,
    name: "The Balmoral Hotel",
    location: "Edinburgh, Scotland",
    rating: 4.7,
    reviews: 156,
    price: 280,
    image: "/scottish-hotel-edinburgh.jpg",
    amenities: ["Restaurant", "Bar", "Spa"],
  },
  {
    id: 3,
    name: "Cotswold Country Resort",
    location: "Cotswolds, England",
    rating: 4.9,
    reviews: 342,
    price: 320,
    image: "/cotswolds-country-hotel.jpg",
    amenities: ["Spa", "Restaurant", "Wifi"],
  },
  {
    id: 4,
    name: "The Peninsula Manchester",
    location: "Manchester, England",
    rating: 4.6,
    reviews: 521,
    price: 240,
    image: "/modern-manchester-hotel.jpg",
    amenities: ["Wifi", "Gym", "Restaurant"],
  },
  {
    id: 5,
    name: "Portmeirion Hotel",
    location: "North Wales, Wales",
    rating: 4.8,
    reviews: 198,
    price: 220,
    image: "/welsh-coastal-hotel.jpg",
    amenities: ["Spa", "Restaurant", "Wifi"],
  },
  {
    id: 6,
    name: "The Goring Hotel",
    location: "London, England",
    rating: 4.7,
    reviews: 412,
    price: 300,
    image: "/elegant-london-hotel.jpg",
    amenities: ["Restaurant", "Bar", "Wifi"],
  },
]

const amenityIcons: Record<string, any> = {
  Wifi: Wifi,
  Restaurant: Utensils,
  Spa: Coffee,
  Bar: Coffee,
  Gym: Coffee,
}

export function FeaturedHotels() {
  return (
    <section className="container mx-auto px-4 py-16">
      <div className="mb-8">
        <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-2">Featured Hotels</h2>
        <p className="text-muted-foreground text-lg">
          Browse through our selection of premium accommodations in the UK
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {hotels.map((hotel) => (
          <Card key={hotel.id} className="overflow-hidden group hover:shadow-lg transition-shadow">
            <div className="relative h-48 bg-muted overflow-hidden">
              <img
                src={hotel.image || "/placeholder.svg"}
                alt={hotel.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute top-3 right-3 bg-card px-2 py-1 rounded-md flex items-center gap-1">
                <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                <span className="font-semibold text-sm">{hotel.rating}</span>
              </div>
            </div>

            <div className="p-5">
              <h3 className="text-xl font-bold text-foreground mb-1">{hotel.name}</h3>
              <div className="flex items-center gap-1 text-muted-foreground mb-3">
                <MapPin className="w-4 h-4" />
                <span className="text-sm">{hotel.location}</span>
              </div>

              <div className="flex items-center gap-1 text-sm text-muted-foreground mb-4">
                <span>({hotel.reviews} reviews)</span>
                <span>•</span>
                <span>{hotel.amenities[0]}</span>
              </div>

              <div className="flex items-center gap-2 mb-4">
                {hotel.amenities.slice(0, 3).map((amenity) => {
                  const Icon = amenityIcons[amenity] || Coffee
                  return (
                    <div key={amenity} className="px-2 py-1 bg-secondary text-secondary-foreground rounded text-xs">
                      {amenity}
                    </div>
                  )
                })}
              </div>

              <div className="flex items-end justify-between">
                <div>
                  <span className="text-sm text-muted-foreground">Per night</span>
                  <div className="text-2xl font-bold text-primary">£{hotel.price}</div>
                </div>
                <Link href={`/hotels/${hotel.id}`}>
                  <Button className="font-semibold">View Rooms</Button>
                </Link>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}

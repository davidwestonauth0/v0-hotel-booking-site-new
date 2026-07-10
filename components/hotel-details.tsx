import { Star, MapPin, Wifi, Coffee, Utensils, Car, Dumbbell, Bell } from "lucide-react"
import { HotelDateSelector } from "@/components/hotel-date-selector"

const amenityIcons: Record<string, any> = {
  "Free Wifi": Wifi,
  Restaurant: Utensils,
  Spa: Coffee,
  "Room Service": Bell,
  Bar: Coffee,
  Gym: Dumbbell,
  Concierge: Bell,
  Parking: Car,
}

interface HotelDetailsProps {
  hotel: {
    name: string
    location: string
    rating: number
    reviews_count: number
    description: string
    image_url: string | null
    amenities: string[]
  }
  checkIn?: string
  checkOut?: string
  guests?: string
}

export function HotelDetails({ hotel, checkIn, checkOut, guests }: HotelDetailsProps) {
  return (
    <section className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-4xl font-bold text-foreground mb-2">{hotel.name}</h1>
        <div className="flex items-center gap-4 text-muted-foreground">
          <div className="flex items-center gap-1">
            <MapPin className="w-4 h-4" />
            <span>{hotel.location}</span>
          </div>
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
            <span className="font-semibold text-foreground">{hotel.rating}</span>
            <span>({hotel.reviews_count} reviews)</span>
          </div>
        </div>
        <HotelDateSelector checkIn={checkIn} checkOut={checkOut} guests={guests} />
      </div>

      <div className="relative h-96 bg-muted rounded-xl overflow-hidden mb-8">
        <img src={hotel.image_url || "/placeholder.svg"} alt={hotel.name} className="w-full h-full object-cover" />
      </div>

      <div className="grid md:grid-cols-3 gap-8 mb-8">
        <div className="md:col-span-2">
          <h2 className="text-2xl font-bold text-foreground mb-3">About this hotel</h2>
          <p className="text-muted-foreground leading-relaxed">{hotel.description}</p>
        </div>

        <div>
          <h2 className="text-2xl font-bold text-foreground mb-3">Amenities</h2>
          <div className="grid grid-cols-2 gap-3">
            {hotel.amenities.map((amenity) => {
              const Icon = amenityIcons[amenity] || Coffee
              return (
                <div key={amenity} className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-primary" />
                  <span className="text-sm text-foreground">{amenity}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

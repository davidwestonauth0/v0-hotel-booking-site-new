import { notFound } from "next/navigation"
import { Header } from "@/components/header"
import { HotelDetails } from "@/components/hotel-details"
import { RoomSelection } from "@/components/room-selection"

const hotels = [
  {
    id: 1,
    name: "The Savoy London",
    location: "London, England",
    rating: 4.8,
    reviews: 284,
    description:
      "Experience luxury at its finest in the heart of London. The Savoy offers world-class service, elegant rooms, and exceptional dining.",
    image: "/luxury-hotel-london-savoy.jpg",
    amenities: ["Free Wifi", "Restaurant", "Spa", "Room Service", "Bar", "Gym", "Concierge", "Parking"],
    rooms: [
      { id: 101, type: "Standard Room", price: 350, capacity: 2, available: 5 },
      { id: 102, type: "Deluxe Room", price: 450, capacity: 2, available: 3 },
      { id: 103, type: "Suite", price: 750, capacity: 4, available: 2 },
    ],
  },
  {
    id: 2,
    name: "Premier Inn Manchester",
    location: "Manchester, England",
    rating: 4.5,
    reviews: 156,
    description:
      "Modern comfort in the heart of Manchester. Perfect for both business and leisure travelers with excellent transport links.",
    image: "/premier-inn-manchester-hotel.jpg",
    amenities: ["Free Wifi", "Restaurant", "Bar", "Room Service", "Parking"],
    rooms: [
      { id: 201, type: "Standard Room", price: 120, capacity: 2, available: 8 },
      { id: 202, type: "Family Room", price: 180, capacity: 4, available: 4 },
    ],
  },
  {
    id: 3,
    name: "Edinburgh Grand Hotel",
    location: "Edinburgh, Scotland",
    rating: 4.7,
    reviews: 203,
    description:
      "Historic elegance meets modern luxury in Scotland's capital. Stunning views of Edinburgh Castle and the Royal Mile.",
    image: "/grand-hotel-edinburgh-scotland.jpg",
    amenities: ["Free Wifi", "Restaurant", "Spa", "Bar", "Room Service", "Gym", "Parking"],
    rooms: [
      { id: 301, type: "Classic Room", price: 180, capacity: 2, available: 6 },
      { id: 302, type: "Executive Room", price: 250, capacity: 2, available: 4 },
      { id: 303, type: "Suite", price: 400, capacity: 4, available: 2 },
    ],
  },
]

export default async function HotelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ checkIn?: string; checkOut?: string; guests?: string }>
}) {
  const { id } = await params
  const { checkIn, checkOut, guests } = await searchParams
  const hotel = hotels.find((h) => h.id === Number.parseInt(id))

  if (!hotel) {
    notFound()
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <HotelDetails hotel={hotel} checkIn={checkIn} checkOut={checkOut} guests={guests} />
        <RoomSelection hotel={hotel} checkIn={checkIn} checkOut={checkOut} guests={guests} />
      </main>
    </div>
  )
}

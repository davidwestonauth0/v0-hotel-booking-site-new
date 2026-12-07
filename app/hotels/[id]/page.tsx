import { notFound } from "next/navigation"
import { Header } from "@/components/header"
import { HotelDetails } from "@/components/hotel-details"
import { RoomSelection } from "@/components/room-selection"
import { RecordBrowsingCity } from "@/components/record-browsing-city"
import { getHotelById } from "@/lib/hotels"

export default async function HotelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ checkIn?: string; checkOut?: string; guests?: string }>
}) {
  const { id } = await params
  const { checkIn, checkOut, guests } = await searchParams
  const hotel = await getHotelById(id)

  if (!hotel) {
    notFound()
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <RecordBrowsingCity city={hotel.location} />
      <main>
        <HotelDetails hotel={hotel} checkIn={checkIn} checkOut={checkOut} guests={guests} />
        <RoomSelection hotel={hotel} checkIn={checkIn} checkOut={checkOut} guests={guests} />
      </main>
    </div>
  )
}

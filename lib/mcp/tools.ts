import "server-only"
import { searchHotels, getHotelById, type HotelSearchResult } from "@/lib/hotels"

export async function searchHotelsForAgent(args: {
  location?: string
  guests?: number
  max_price?: number
}) {
  const hotels = await searchHotels({
    location: args.location,
    guests: args.guests,
    maxPrice: args.max_price,
  })
  return hotels.map(summarizeHotel)
}

function summarizeHotel(hotel: HotelSearchResult) {
  return {
    hotel_id: hotel.id,
    name: hotel.name,
    location: hotel.location,
    rating: hotel.rating,
    reviews_count: hotel.reviews_count,
    price_from: hotel.priceFrom,
    image_url: hotel.image_url,
    amenities: hotel.amenities,
  }
}

export async function getHotelDetailsForAgent(args: { hotel_id: string }) {
  const hotel = await getHotelById(args.hotel_id)
  if (!hotel) throw new Error(`Hotel ${args.hotel_id} not found`)

  return {
    hotel_id: hotel.id,
    name: hotel.name,
    location: hotel.location,
    description: hotel.description,
    rating: hotel.rating,
    reviews_count: hotel.reviews_count,
    amenities: hotel.amenities,
    image_url: hotel.image_url,
    rooms: hotel.rooms.map((room) => ({
      room_id: room.id,
      type: room.type,
      price_per_night: room.price,
      capacity: room.capacity,
    })),
  }
}

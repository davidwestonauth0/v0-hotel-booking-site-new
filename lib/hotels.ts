import "server-only"
import { createClient } from "@/lib/supabase/server"

export interface Room {
  id: string
  hotel_id: string
  type: string
  price: number
  capacity: number
  available_count: number
}

export interface Hotel {
  id: string
  name: string
  location: string
  description: string
  image_url: string | null
  rating: number
  reviews_count: number
  amenities: string[]
}

export interface HotelWithRooms extends Hotel {
  rooms: Room[]
}

export interface HotelSearchResult extends HotelWithRooms {
  priceFrom: number
}

function getSearchTerms(raw?: string): string[] {
  if (!raw) return []
  return raw
    .trim()
    .replace(/[(),.%*]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
}

function withPriceFrom(hotel: HotelWithRooms): HotelSearchResult {
  const priceFrom = hotel.rooms.length > 0 ? Math.min(...hotel.rooms.map((r) => r.price)) : 0
  return { ...hotel, priceFrom }
}

export async function searchHotels(args: {
  location?: string
  guests?: number
  maxPrice?: number
  limit?: number
}): Promise<HotelSearchResult[]> {
  const supabase = await createClient()
  const limit = args.limit ?? 20

  let query = supabase
    .from("hotels")
    .select("*, rooms(*)")
    .order("rating", { ascending: false })
    .limit(limit)

  for (const term of getSearchTerms(args.location)) {
    query = query.or(
      `name.ilike.%${term}%,location.ilike.%${term}%,description.ilike.%${term}%`,
    )
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  let hotels = (data || []) as HotelWithRooms[]

  if (args.guests) {
    hotels = hotels
      .map((h) => ({ ...h, rooms: h.rooms.filter((r) => r.capacity >= args.guests!) }))
      .filter((h) => h.rooms.length > 0)
  }

  let results = hotels.map(withPriceFrom)

  if (args.maxPrice !== undefined) {
    results = results.filter((h) => h.priceFrom <= args.maxPrice!)
  }

  return results
}

export async function getFeaturedHotels(limit = 6): Promise<HotelSearchResult[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("hotels")
    .select("*, rooms(*)")
    .order("reviews_count", { ascending: false })
    .limit(limit)

  if (error) throw new Error(error.message)
  return ((data || []) as HotelWithRooms[]).map(withPriceFrom)
}

export async function getHotelById(id: string): Promise<HotelWithRooms | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("hotels")
    .select("*, rooms(*)")
    .eq("id", id)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return (data as HotelWithRooms | null) ?? null
}

export async function getRoomById(id: string): Promise<Room | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from("rooms").select("*").eq("id", id).maybeSingle()

  if (error) throw new Error(error.message)
  return (data as Room | null) ?? null
}

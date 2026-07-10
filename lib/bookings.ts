import "server-only"
import { createClient } from "@/lib/supabase/server"
import { getRoomById } from "@/lib/hotels"

export interface Booking {
  id: string
  user_sub: string | null
  guest_name: string
  guest_email: string
  hotel_id: string
  room_id: string
  check_in: string
  check_out: string
  guests: number
  total_price: number
  status: string
  calendar_event_id: string | null
  org_id: string | null
  booked_by_sub: string | null
  guest_session_id: string | null
  created_at: string
}

export interface BookingWithDetails extends Booking {
  hotels: { name: string; location: string; image_url: string | null }
  rooms: { type: string }
}

async function countOverlappingBookings(roomId: string, checkIn: string, checkOut: string): Promise<number> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from("bookings")
    .select("id", { count: "exact" })
    .eq("room_id", roomId)
    .neq("status", "cancelled")
    .lt("check_in", checkOut)
    .gt("check_out", checkIn)

  if (error) {
    console.error("countOverlappingBookings error:", JSON.stringify(error))
    throw new Error(error.message || `${error.code}: ${error.details || error.hint || "unknown Supabase error"}`)
  }
  return count ?? 0
}

export async function checkRoomAvailability(roomId: string, checkIn: string, checkOut: string): Promise<boolean> {
  const room = await getRoomById(roomId)
  if (!room) throw new Error(`Room ${roomId} not found`)
  const overlapping = await countOverlappingBookings(roomId, checkIn, checkOut)
  return overlapping < room.available_count
}

export async function createBooking(args: {
  hotelId: string
  roomId: string
  checkIn: string
  checkOut: string
  guests: number
  guestName: string
  guestEmail: string
  userSub?: string | null
  orgId?: string | null
  bookedBySub?: string | null
  guestSessionId?: string | null
}): Promise<Booking> {
  const checkInDate = new Date(args.checkIn)
  const checkOutDate = new Date(args.checkOut)
  if (isNaN(checkInDate.getTime()) || isNaN(checkOutDate.getTime())) {
    throw new Error("Check-in and check-out dates are required")
  }
  if (checkOutDate <= checkInDate) {
    throw new Error("Check-out date must be after check-in date")
  }

  const room = await getRoomById(args.roomId)
  if (!room) throw new Error(`Room ${args.roomId} not found`)

  const available = await checkRoomAvailability(args.roomId, args.checkIn, args.checkOut)
  if (!available) {
    throw new Error("This room is no longer available for the selected dates")
  }

  const nights = Math.max(
    1,
    Math.round((new Date(args.checkOut).getTime() - new Date(args.checkIn).getTime()) / (1000 * 60 * 60 * 24)),
  )
  const totalPrice = room.price * nights

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      user_sub: args.userSub ?? null,
      guest_name: args.guestName,
      guest_email: args.guestEmail,
      hotel_id: args.hotelId,
      room_id: args.roomId,
      check_in: args.checkIn,
      check_out: args.checkOut,
      guests: args.guests,
      total_price: totalPrice,
      status: "confirmed",
      org_id: args.orgId ?? null,
      booked_by_sub: args.bookedBySub ?? null,
      guest_session_id: args.guestSessionId ?? null,
    })
    .select("*")
    .single()

  if (error) throw new Error(error.message)
  return data as Booking
}

// Links guest bookings made under `guestSessionId` to the newly
// authenticated user, once they register a passkey and complete the native-
// to-web session transfer. Only claims bookings that aren't already owned by
// a user, so a stale/replayed sid can't hijack someone else's booking.
export async function claimGuestBookings(guestSessionId: string, userSub: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("bookings")
    .update({ user_sub: userSub })
    .eq("guest_session_id", guestSessionId)
    .is("user_sub", null)

  if (error) throw new Error(error.message)
}

export async function getBookingsForUser(userSub: string): Promise<BookingWithDetails[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("bookings")
    .select("*, hotels(name, location, image_url), rooms(type)")
    .eq("user_sub", userSub)
    .order("check_in", { ascending: false })

  if (error) throw new Error(error.message)
  return (data || []) as BookingWithDetails[]
}

export async function getBookingsForOrg(orgId: string): Promise<BookingWithDetails[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("bookings")
    .select("*, hotels(name, location, image_url), rooms(type)")
    .eq("org_id", orgId)
    .order("check_in", { ascending: false })

  if (error) throw new Error(error.message)
  return (data || []) as BookingWithDetails[]
}

export async function getBookingById(id: string): Promise<BookingWithDetails | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("bookings")
    .select("*, hotels(name, location, image_url), rooms(type)")
    .eq("id", id)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return (data as BookingWithDetails | null) ?? null
}

export async function setBookingCalendarEventId(id: string, calendarEventId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from("bookings").update({ calendar_event_id: calendarEventId }).eq("id", id)
  if (error) throw new Error(error.message)
}

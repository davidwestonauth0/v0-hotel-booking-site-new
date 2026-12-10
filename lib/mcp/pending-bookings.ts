import type { McpCreateBookingInput } from "./bookings-client"

export interface PendingBooking {
  userSub: string
  bookingInput: McpCreateBookingInput
  total: number
  expiresAt: number
}

// In-memory store — sufficient for a single-instance server.
// For multi-instance deployments, replace with Redis or a shared KV store.
const store = new Map<string, PendingBooking>()

export function storePendingBooking(authReqId: string, data: PendingBooking): void {
  store.set(authReqId, data)
}

export function getPendingBooking(authReqId: string): PendingBooking | undefined {
  const booking = store.get(authReqId)
  if (!booking) return undefined
  if (booking.expiresAt < Date.now()) {
    store.delete(authReqId)
    return undefined
  }
  return booking
}

export function clearPendingBooking(authReqId: string): void {
  store.delete(authReqId)
}

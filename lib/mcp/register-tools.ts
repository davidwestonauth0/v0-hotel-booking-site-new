import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"

import { searchHotelsForAgent, getHotelDetailsForAgent } from "./tools"
import { mcpCreateBooking, mcpListBookings } from "./bookings-client"
import { auth0Mcp } from "./auth0"
import { startCibaRequest, pollCibaRequest } from "./ciba"
import { storePendingBooking, getPendingBooking, clearPendingBooking } from "./pending-bookings"
import { getHotelById } from "@/lib/hotels"

const BOOKING_APPROVAL_THRESHOLD = Number(process.env.BOOKING_APPROVAL_THRESHOLD ?? "500")

function nightsBetween(checkIn: string, checkOut: string): number {
  const ms = new Date(checkOut).getTime() - new Date(checkIn).getTime()
  return Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)))
}

const searchHotelsSchema = {
  location: z.string().optional().describe("City or region to search in, e.g. 'London' or 'Scotland'"),
  guests: z.number().optional().describe("Number of guests the room must accommodate"),
  max_price: z.number().optional().describe("Maximum price per night in GBP"),
} as const

const getHotelDetailsSchema = {
  hotel_id: z.string().describe("Hotel UUID, from search_hotels results"),
} as const

const bookHotelSchema = {
  hotel_id: z.string().describe("Hotel UUID"),
  room_id: z.string().describe("Room UUID, from get_hotel_details results"),
  check_in: z.string().describe("Check-in date, ISO-8601 (YYYY-MM-DD)"),
  check_out: z.string().describe("Check-out date, ISO-8601 (YYYY-MM-DD)"),
  guests: z.number().describe("Number of guests"),
} as const

const getCustomerBookingsSchema = {} as const

const confirmApprovedBookingSchema = {
  auth_req_id: z
    .string()
    .describe("The auth_req_id returned by book_hotel when approval was required."),
} as const

function jsonContent(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] }
}

function errorContent(error: unknown) {
  return {
    content: [{ type: "text" as const, text: `Error: ${error instanceof Error ? error.message : "Unknown error"}` }],
    isError: true,
  }
}

export function registerTools(server: McpServer) {
  server.registerTool(
    "search_hotels",
    {
      title: "Search Hotels",
      description: "Search for hotels, optionally filtered by location, guest count, and max price per night.",
      inputSchema: searchHotelsSchema,
      annotations: { readOnlyHint: true },
    },
    auth0Mcp.requireScopes<typeof searchHotelsSchema>(["hotels:read"], async (args) => {
      try {
        return jsonContent(await searchHotelsForAgent(args))
      } catch (error) {
        return errorContent(error)
      }
    }),
  )

  server.registerTool(
    "get_hotel_details",
    {
      title: "Get Hotel Details",
      description: "Get full details for a hotel, including its available room types and prices.",
      inputSchema: getHotelDetailsSchema,
      annotations: { readOnlyHint: true },
    },
    auth0Mcp.requireScopes<typeof getHotelDetailsSchema>(["hotels:read"], async (args) => {
      try {
        return jsonContent(await getHotelDetailsForAgent(args))
      } catch (error) {
        return errorContent(error)
      }
    }),
  )

  // book_hotel and get_customer_bookings cross an audience boundary: rather
  // than writing to the database in-process, they exchange the caller's
  // MCP-audience token (authInfo.token) for a Bookings-audience token
  // (RFC 8693 on-behalf-of exchange) and call the same /api/bookings the
  // website itself uses — one real API, two authenticated ways to reach it.
  // Guest identity still comes from the verified token (authInfo.extra),
  // never from caller-supplied arguments, so no caller can book "as" or look
  // up bookings for an arbitrary email address.
  server.registerTool(
    "book_hotel",
    {
      title: "Book Hotel",
      description:
        "Book a room for the given dates, for the authenticated caller. Confirm all details with the user before calling this.",
      inputSchema: bookHotelSchema,
      annotations: { readOnlyHint: false },
    },
    auth0Mcp.requireScopes<typeof bookHotelSchema>(["hotels:write"], async (args, { authInfo }) => {
      try {
        if (!authInfo.extra.email) {
          return errorContent(new Error("Your access token doesn't include an email claim required to book."))
        }

        const bookingInput = {
          hotelId: args.hotel_id,
          roomId: args.room_id,
          checkIn: args.check_in,
          checkOut: args.check_out,
          guests: args.guests,
          guestName: authInfo.extra.name ?? authInfo.extra.email,
          guestEmail: authInfo.extra.email,
        }

        const hotel = await getHotelById(args.hotel_id)
        const room = hotel?.rooms.find((r) => r.id === args.room_id)
        const nights = nightsBetween(args.check_in, args.check_out)
        const estimatedTotal = (room?.price ?? 0) * nights

        if (estimatedTotal > BOOKING_APPROVAL_THRESHOLD) {
          const ciba = await startCibaRequest({
            userSub: authInfo.extra.sub,
            total: estimatedTotal,
            itemCount: nights,
          })

          storePendingBooking(ciba.auth_req_id, {
            userSub: authInfo.extra.sub,
            bookingInput,
            total: estimatedTotal,
            expiresAt: Date.now() + ciba.expires_in * 1000,
          })

          return jsonContent({
            requires_approval: true,
            auth_req_id: ciba.auth_req_id,
            expires_in: ciba.expires_in,
            estimated_total: estimatedTotal,
            message:
              `Stay total £${estimatedTotal.toFixed(2)} exceeds the approval limit. ` +
              `An approval email has been sent to the account holder. ` +
              `Ask them to approve it, then call confirm_approved_booking with ` +
              `auth_req_id "${ciba.auth_req_id}".`,
          })
        }

        const booking = await mcpCreateBooking(authInfo.token, bookingInput)
        return jsonContent(booking)
      } catch (error) {
        return errorContent(error)
      }
    }),
  )

  server.registerTool(
    "confirm_approved_booking",
    {
      title: "Confirm Approved Booking",
      description:
        "Checks whether a high-value booking has been approved by the account holder " +
        "via email, then places the booking if so. Call this after book_hotel returns " +
        "requires_approval: true, once the user tells you they have approved the request.",
      inputSchema: confirmApprovedBookingSchema,
      annotations: { readOnlyHint: false },
    },
    auth0Mcp.requireScopes<typeof confirmApprovedBookingSchema>(
      ["hotels:write"],
      async (args, { authInfo }) => {
        try {
          const pending = getPendingBooking(args.auth_req_id)
          if (!pending) {
            return errorContent(
              new Error(
                "No pending booking found for this auth_req_id — it may have expired. " +
                  "Please start over with book_hotel.",
              ),
            )
          }

          if (pending.userSub !== authInfo.extra.sub) {
            return errorContent(new Error("This booking belongs to a different user."))
          }

          const poll = await pollCibaRequest(args.auth_req_id)

          if (poll.status === "pending") {
            return jsonContent({
              status: "pending",
              message:
                "Approval is still pending — the account holder has not yet responded " +
                "to the email. Try again after they confirm.",
            })
          }

          if (poll.status === "denied") {
            clearPendingBooking(args.auth_req_id)
            return jsonContent({
              status: "denied",
              message: `Booking was declined: ${poll.reason}`,
            })
          }

          // Approved — place the booking using the caller's fresh MCP token.
          clearPendingBooking(args.auth_req_id)
          const booking = await mcpCreateBooking(authInfo.token, pending.bookingInput)
          return jsonContent({
            success: true,
            status: "approved",
            booking,
            message: "Booking approved and confirmed successfully.",
          })
        } catch (error) {
          return errorContent(error)
        }
      },
    ),
  )

  server.registerTool(
    "get_customer_bookings",
    {
      title: "Get Customer Bookings",
      description: "List bookings for the authenticated caller.",
      inputSchema: getCustomerBookingsSchema,
      annotations: { readOnlyHint: true },
    },
    auth0Mcp.requireScopes<typeof getCustomerBookingsSchema>(["hotels:read"], async (_args, { authInfo }) => {
      try {
        return jsonContent(await mcpListBookings(authInfo.token))
      } catch (error) {
        return errorContent(error)
      }
    }),
  )
}

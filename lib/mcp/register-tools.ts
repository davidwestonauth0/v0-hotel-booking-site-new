import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"

import { searchHotelsForAgent, getHotelDetailsForAgent } from "./tools"
import { mcpCreateBooking, mcpListBookings } from "./bookings-client"
import { auth0Mcp } from "./auth0"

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
        const booking = await mcpCreateBooking(authInfo.token, {
          hotelId: args.hotel_id,
          roomId: args.room_id,
          checkIn: args.check_in,
          checkOut: args.check_out,
          guests: args.guests,
          guestName: authInfo.extra.name ?? authInfo.extra.email,
          guestEmail: authInfo.extra.email,
        })
        return jsonContent(booking)
      } catch (error) {
        return errorContent(error)
      }
    }),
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

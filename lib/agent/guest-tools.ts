import { tool, type Tool } from "ai"
import { z } from "zod"

import { searchHotelsForAgent, getHotelDetailsForAgent } from "@/lib/mcp/tools"

// Guest-safe equivalents of the MCP search_hotels/get_hotel_details tools.
// Guests have no Auth0 session, so openMcpSession() (which calls
// auth0.getAccessToken() and throws without one) is never reachable — these
// call the same underlying Supabase-only functions the MCP server wraps,
// with identical output shapes.
export function createGuestHotelTools(): Record<string, Tool> {
  return {
    search_hotels: tool({
      description: "Search for hotels, optionally filtered by location, guest count, and max price per night.",
      inputSchema: z.object({
        location: z.string().optional().describe("City or region to search in, e.g. 'London' or 'Scotland'"),
        guests: z.number().optional().describe("Number of guests the room must accommodate"),
        max_price: z.number().optional().describe("Maximum price per night in GBP"),
      }),
      execute: async (args) => searchHotelsForAgent(args),
    }),
    get_hotel_details: tool({
      description: "Get full details for a hotel, including its available room types and prices.",
      inputSchema: z.object({
        hotel_id: z.string().describe("Hotel UUID, from search_hotels results"),
      }),
      execute: async (args) => getHotelDetailsForAgent(args),
    }),
  }
}

// Pure pass-through signal — no backend call. Guests can browse, but booking
// requires a real Auth0 identity (the booking is made on-behalf-of the
// signed-in user). This tool's only purpose is a structured tool output the
// chat UI keys off to render the sign-in options inline.
export const startGuestLoginTool: Tool = tool({
  description:
    "Call this when a guest is ready to book. Sign-in is required before any booking can be " +
    "made — this surfaces the sign-in options (passkey, emailed code, or redirect to account " +
    "sign-in). Pass along the email/name if already mentioned in conversation.",
  inputSchema: z.object({
    email: z.string().email().optional(),
    name: z.string().optional(),
  }),
  execute: async ({ email, name }) => ({ email, name }),
})

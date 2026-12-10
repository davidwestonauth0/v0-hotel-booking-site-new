import {
  streamText,
  tool,
  convertToModelMessages,
  stepCountIs,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type Tool,
  type UIMessage,
  type UIMessageStreamWriter,
} from "ai"
import { z } from "zod"
import { google } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { setAIContext, getAsyncAuthorizationCredentials } from "@auth0/ai-vercel"
import { errorSerializer, withInterruptions } from "@auth0/ai-vercel/interrupts"
import { Auth0Interrupt, TokenVaultInterrupt } from "@auth0/ai/interrupts"

import { auth0 } from "@/lib/auth0"
import { openMcpSession, getMcpAccessToken } from "@/lib/agent/mcp-client"
import { getHotelById } from "@/lib/hotels"
import { addBookingToCalendarTool } from "@/lib/agent/calendar-tool"
import { createGuestHotelTools, startGuestLoginTool } from "@/lib/agent/guest-tools"
import { createBookingHighValueAuthorizer } from "@/lib/auth0-ai"
import { runWithAgentRequestContext } from "@/lib/agent/request-context"
import { mcpCreateBooking, createBookingWithBearerToken } from "@/lib/mcp/bookings-client"

const APPROVAL_THRESHOLD = Number(process.env.BOOKING_APPROVAL_THRESHOLD ?? "500")

// Use LiteLLM (pointed at Claude) when running locally; fall back to Gemini on Vercel.
const agentModel = process.env.VERCEL
  ? google(process.env.AGENT_MODEL ?? "gemini-2.5-flash")
  : createOpenAI({
      baseURL: process.env.LITELLM_BASE_URL ?? "http://localhost:4000",
      apiKey: process.env.LITELLM_API_KEY ?? "placeholder",
    }).chat(process.env.LITELLM_MODEL ?? "claude-opus-4-8")

function buildSystemPrompt(user: { name?: string; email?: string; sub: string }) {
  const name = user.name ?? user.email ?? "the guest"

  return `You are HotelZero's AI booking assistant, helping guests search for and book hotels across the UK.

The guest is signed in. Their details:
- Name: ${name}
- Email: ${user.email ?? "unknown"}

You have access to:
- search_hotels / get_hotel_details to find hotels and room options.
- book_hotel to place a confirmed booking for the signed-in guest. Always confirm the hotel, room type, dates, and total price with the guest before calling book_hotel.
- get_customer_bookings to look up the signed-in guest's existing bookings.
- add_booking_to_calendar to add a confirmed booking to the guest's Google Calendar. Only call this after a booking exists and the guest has asked for it to be added to their calendar.

Conversation style:
- Be warm, concise, and helpful.
- Ask for one piece of missing information at a time.
- Always show prices in GBP (£).`
}

function buildGuestSystemPrompt() {
  return `You are HotelZero's AI booking assistant, helping guests search for and book hotels across the UK.

The guest is browsing without being signed in.

You have access to:
- search_hotels / get_hotel_details to find hotels and room options.
- start_guest_login to start the sign-in flow once the guest is ready to book.

Booking:
- Booking requires sign-in — there is no guest booking through this assistant.
- Once the guest has chosen a hotel, room type, dates and number of guests, call start_guest_login. Pass along their email/name if they've already mentioned it. Don't ask for anything else first.
- After calling start_guest_login, briefly tell them to use one of the sign-in options that just appeared, then wait.
- Do not offer calendar bookings or booking lookups — those need a signed-in account.

Conversation style:
- Be warm, concise, and helpful.
- Ask for one piece of missing information at a time.
- Always show prices in GBP (£).`
}

export async function POST(req: Request) {
  if (!auth0) {
    return Response.json({ error: "Auth0 not configured" }, { status: 503 })
  }
  const session = await auth0.getSession()
  const user = session?.user ?? null

  const { id, messages } = (await req.json()) as { id?: string; messages: UIMessage[] }
  setAIContext({ threadID: id ?? crypto.randomUUID() })

  // Guests have no session, so the MCP session (which needs an Auth0 access
  // token) is never opened for them — they get Supabase-backed browse tools
  // plus start_guest_login, which makes the chat render sign-in options.
  const mcpSession = user ? await openMcpSession() : null
  const mcpAccessToken = user ? await getMcpAccessToken() : null

  const tools: Record<string, Tool> = mcpSession
    ? {
        ...buildAuthenticatedTools(mcpSession, mcpAccessToken!, {
          name: user?.name,
          email: user?.email,
        }),
        add_booking_to_calendar: addBookingToCalendarTool as Tool,
      }
    : {
        ...createGuestHotelTools(),
        start_guest_login: startGuestLoginTool,
      }

  // Wrapping in runWithAgentRequestContext (rather than passing userSub
  // through the call chain) is what lets createBookingHighValueAuthorizer
  // (lib/auth0-ai.ts) be a stable, module-level singleton instead of
  // recreated per request — see the comment there for why that matters.
  function buildStream() {
    return createUIMessageStream<UIMessage>({
      originalMessages: messages,
      execute: withInterruptions(
        async ({ writer }: { writer: UIMessageStreamWriter<UIMessage> }) => {
          const modelMessages = await convertToModelMessages(messages)
          const result = streamText({
            model: agentModel,
            system: user
              ? buildSystemPrompt(user as { name?: string; email?: string; sub: string })
              : buildGuestSystemPrompt(),
            messages: modelMessages,
            tools,
            stopWhen: stepCountIs(15),
          })
          writer.merge(
            result.toUIMessageStream({
              sendReasoning: true,
              onError: (error) => {
                // Re-throw Auth0Interrupts so they escape as stream-level errors,
                // which errorSerializer can serialize as AUTH0_AI_INTERRUPTION:...
                // for useInterruptions to catch on the client. Use behavior:
                // "reload" for TokenVaultInterrupt so resume() regenerates the
                // last turn instead of calling addToolResult (no toolCallId here).
                if (error instanceof Auth0Interrupt) {
                  const interrupt =
                    error instanceof TokenVaultInterrupt
                      ? new TokenVaultInterrupt(error.message, {
                          connection: error.connection,
                          scopes: error.scopes,
                          requiredScopes: error.requiredScopes,
                          authorizationParams: error.authorizationParams,
                          behavior: "reload",
                        })
                      : error
                  const wrapper = new Error(interrupt.message)
                  ;(wrapper as unknown as { cause: Auth0Interrupt }).cause = interrupt
                  throw wrapper
                }
                return `Tool error: ${error instanceof Error ? error.message : String(error)}`
              },
            }),
          )
        },
        { messages, tools },
      ),
      onError: errorSerializer((err: unknown) => {
        console.error("[/api/agent] error:", err)
        return `Agent error: ${(err as Error).message}`
      }),
      onFinish: async () => {
        await mcpSession?.close()
      },
    })
  }

  const stream = user
    ? runWithAgentRequestContext({ userSub: user.sub }, buildStream)
    : buildStream()

  return createUIMessageStreamResponse({ stream })
}

function buildAuthenticatedTools(
  mcpSession: Awaited<ReturnType<typeof openMcpSession>>,
  mcpAccessToken: string,
  guest: { name?: string | null; email?: string | null },
): Record<string, Tool> {
  const guestName = guest.name ?? guest.email ?? "Guest"
  const guestEmail = guest.email ?? ""
  const bookHotelHighValue = createBookingHighValueAuthorizer(
    tool({
      description:
        `Book a room for a stay whose estimated total exceeds £${APPROVAL_THRESHOLD}. ` +
        "The account holder will receive an email asking them to approve the booking. " +
        "The booking is only placed after they approve.",
      inputSchema: z.object({
        estimated_total: z
          .number()
          .describe("Your best estimate of the stay total in GBP (price per night × nights)."),
        hotel_id: z.string().describe("Hotel UUID"),
        room_id: z.string().describe("Room UUID, from get_hotel_details results"),
        check_in: z.string().describe("Check-in date, ISO-8601 (YYYY-MM-DD)"),
        check_out: z.string().describe("Check-out date, ISO-8601 (YYYY-MM-DD)"),
        guests: z.number().describe("Number of guests"),
      }),
      execute: async ({ hotel_id, room_id, check_in, check_out, guests }) => {
        try {
          // Use the CIBA-issued token itself (scoped to BOOKINGS_AUDIENCE
          // with the RAR authorizationDetails from
          // createBookingHighValueAuthorizer) rather than the unrelated
          // MCP-bridge token — this gets the Bookings API a token bound to
          // exactly what the account holder approved.
          const credentials = getAsyncAuthorizationCredentials()
          if (!credentials) {
            throw new Error("No CIBA credentials available after approval")
          }
          const booking = await createBookingWithBearerToken(credentials.accessToken, {
            hotelId: hotel_id,
            roomId: room_id,
            checkIn: check_in,
            checkOut: check_out,
            guests,
            guestName,
            guestEmail,
          })
          return { success: true, booking, message: "Booking approved and confirmed successfully." }
        } catch (err) {
          console.error("[book_hotel_high_value] booking creation failed:", err)
          const message = err instanceof Error ? err.message : String(err)
          return {
            success: false,
            error: message,
            message: `Could not place the booking: ${message}. Please try again or contact support.`,
          }
        }
      },
    }),
  )

  // Shadow the MCP book_hotel *tool* with a direct implementation that never
  // triggers CIBA — the tool wrapper's own threshold check (lib/mcp/register-tools.ts)
  // would send an approval email independently of this wrapper, causing
  // duplicate emails. This still calls mcpCreateBooking(), the same
  // OBO-exchange-and-POST helper the tool itself uses underneath — only the
  // wrapper (and its bundled CIBA logic) is bypassed, not the exchange.
  const mcpBookHotelTool = mcpSession.tools["book_hotel"]
  const bookHotelDirect: Tool | undefined = mcpBookHotelTool
    ? {
        ...mcpBookHotelTool,
        execute: async (args: {
          hotel_id: string
          room_id: string
          check_in: string
          check_out: string
          guests: number
        }) => {
          const hotel = await getHotelById(args.hotel_id)
          const room = hotel?.rooms.find((r) => r.id === args.room_id)
          const ms = new Date(args.check_out).getTime() - new Date(args.check_in).getTime()
          const nights = Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)))
          const estimatedTotal = (room?.price ?? 0) * nights
          if (estimatedTotal > APPROVAL_THRESHOLD) {
            return {
              requires_approval: true,
              estimated_total: estimatedTotal,
              message: `Stay total £${estimatedTotal.toFixed(2)} exceeds the approval limit. Use book_hotel_high_value to place this booking.`,
            }
          }
          try {
            const booking = await mcpCreateBooking(mcpAccessToken, {
              hotelId: args.hotel_id,
              roomId: args.room_id,
              checkIn: args.check_in,
              checkOut: args.check_out,
              guests: args.guests,
              guestName,
              guestEmail,
            })
            return { success: true, booking, message: "Booking confirmed successfully." }
          } catch (err) {
            console.error("[book_hotel] mcpCreateBooking failed:", err)
            const message = err instanceof Error ? err.message : String(err)
            return {
              success: false,
              error: message,
              message: `Could not complete the booking: ${message}. Please try again or contact support.`,
            }
          }
        },
      }
    : undefined

  return {
    ...mcpSession.tools,
    ...(bookHotelDirect ? { book_hotel: bookHotelDirect } : {}),
    book_hotel_high_value: bookHotelHighValue,
  }
}

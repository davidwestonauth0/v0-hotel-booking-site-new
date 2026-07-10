import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type Tool,
  type UIMessage,
  type UIMessageStreamWriter,
} from "ai"
import { google } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { setAIContext } from "@auth0/ai-vercel"
import { errorSerializer, withInterruptions } from "@auth0/ai-vercel/interrupts"
import { Auth0Interrupt, TokenVaultInterrupt } from "@auth0/ai/interrupts"

import { auth0 } from "@/lib/auth0"
import { openMcpSession } from "@/lib/agent/mcp-client"
import { addBookingToCalendarTool } from "@/lib/agent/calendar-tool"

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

export async function POST(req: Request) {
  if (!auth0) {
    return Response.json({ error: "Auth0 not configured" }, { status: 503 })
  }
  const session = await auth0.getSession()
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id, messages } = (await req.json()) as { id?: string; messages: UIMessage[] }
  setAIContext({ threadID: id ?? crypto.randomUUID() })

  const mcpSession = await openMcpSession()

  const tools: Record<string, Tool> = {
    ...mcpSession.tools,
    add_booking_to_calendar: addBookingToCalendarTool as Tool,
  }

  const stream = createUIMessageStream<UIMessage>({
    originalMessages: messages,
    execute: withInterruptions(
      async ({ writer }: { writer: UIMessageStreamWriter<UIMessage> }) => {
        const modelMessages = await convertToModelMessages(messages)
        const result = streamText({
          model: agentModel,
          system: buildSystemPrompt(session.user as { name?: string; email?: string; sub: string }),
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
      await mcpSession.close()
    },
  })

  return createUIMessageStreamResponse({ stream })
}

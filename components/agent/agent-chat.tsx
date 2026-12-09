"use client"

import { useEffect, useRef, useState } from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, isToolUIPart, getToolName } from "ai"
import { useInterruptions } from "@auth0/ai-vercel/react"
import { TokenVaultInterrupt } from "@auth0/ai/interrupts"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Bot, User, Loader2, Send, Sparkles, CalendarPlus } from "lucide-react"
import { cn } from "@/lib/utils"
import { TokenVaultConsent } from "@/components/auth0-ai/TokenVault"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { consumePersistedAgentChat, persistAgentChatBeforeRedirect } from "@/lib/agent/chat-persistence"
import type { UIMessage } from "ai"

const SUGGESTED_QUERIES = [
  "Find me a hotel in London for 2 guests",
  "What rooms does the Edinburgh Grand Hotel have?",
  "Show me my bookings",
]

const TOOL_LABELS: Record<string, string> = {
  search_hotels: "Searching hotels",
  get_hotel_details: "Getting hotel details",
  book_hotel: "Booking hotel",
  get_customer_bookings: "Looking up bookings",
  add_booking_to_calendar: "Adding to calendar",
  start_guest_login: "Sign-in required",
}

function ToolCallBubble({ toolName, state }: { toolName: string; state: string }) {
  return (
    <div className="my-2 p-3 bg-muted/50 rounded-lg border border-border/50">
      <div className="flex items-center gap-2">
        <Badge variant="secondary" className="gap-1">
          {toolName === "add_booking_to_calendar" ? <CalendarPlus className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
          <span>{TOOL_LABELS[toolName] ?? toolName}</span>
        </Badge>
        {(state === "input-streaming" || state === "input-available") && (
          <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />
        )}
      </div>
    </div>
  )
}

export function AgentChat() {
  const [input, setInput] = useState("")
  const bottomRef = useRef<HTMLDivElement>(null)
  // Resuming after a guest sign-in redirect (lib/agent/chat-persistence.ts) —
  // consumed once on first render; later re-renders find this populated.
  const resumeRef = useRef<{ id: string; messages: UIMessage[]; wasResumed: boolean } | null>(null)
  if (resumeRef.current === null) {
    const persisted = consumePersistedAgentChat()
    resumeRef.current = persisted
      ? { id: persisted.id, messages: persisted.messages, wasResumed: true }
      : { id: crypto.randomUUID(), messages: [], wasResumed: false }
  }
  const hasSentResumeNudgeRef = useRef(false)

  const { messages, sendMessage, status, toolInterrupt } = useInterruptions((handler) =>
    useChat({
      id: resumeRef.current!.id,
      messages: resumeRef.current!.messages,
      transport: new DefaultChatTransport({ api: "/api/agent" }),
      onError: handler((err) => console.error("[agent]", err)),
    }),
  )

  // Passed to GuestLoginPrompt — called right before any sign-in redirect so
  // the transcript survives the round trip.
  const handleBeforeRedirect = () => {
    persistAgentChatBeforeRedirect(resumeRef.current!.id, messages)
  }

  // After sign-in the restored transcript has the full pending booking
  // context — this nudges the model to act on it now the server sees a session.
  useEffect(() => {
    if (!resumeRef.current?.wasResumed || hasSentResumeNudgeRef.current) return
    hasSentResumeNudgeRef.current = true
    sendMessage({ text: "I've signed in — please continue with my booking." })
  }, [sendMessage])

  const isLoading = status === "streaming" || status === "submitted"

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return
    sendMessage({ text: input })
    setInput("")
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isLoading])

  const interruptIsTokenVault = toolInterrupt && TokenVaultInterrupt.isInterrupt(toolInterrupt)

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-8 px-2">
            <Sparkles className="h-8 w-8 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground mb-4">
              Ask me to search hotels, book one, or add a booking to your calendar
            </p>
            <div className="grid grid-cols-1 gap-2 w-full max-w-xs">
              {SUGGESTED_QUERIES.map((q, i) => (
                <Button
                  key={i}
                  variant="outline"
                  size="sm"
                  className="text-xs h-auto py-2 px-3 justify-start text-left"
                  onClick={() => sendMessage({ text: q })}
                >
                  {q}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn("flex gap-2", message.role === "user" ? "justify-end" : "justify-start")}
              >
                {message.role === "assistant" && (
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
                    <Bot className="h-3.5 w-3.5 text-primary" />
                  </div>
                )}
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2",
                    message.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
                  )}
                >
                  {message.parts.map((part, index) => {
                    if (part.type === "text") {
                      return (
                        <div key={index} className="text-sm leading-relaxed whitespace-pre-wrap">
                          {part.text}
                        </div>
                      )
                    }
                    if (isToolUIPart(part) && getToolName(part) === "start_guest_login") {
                      const out = part.state === "output-available" ? (part.output as { email?: string }) : null
                      return out ? (
                        <GuestLoginPrompt
                          key={index}
                          initialEmail={out.email ?? ""}
                          returnTo="/?agent_login=1"
                          onBeforeRedirect={handleBeforeRedirect}
                          title="Sign in to book"
                          description="Use a passkey or an emailed code — I'll pick up right where we left off."
                          className="p-3 mt-2 bg-background border-border"
                        />
                      ) : (
                        <ToolCallBubble key={index} toolName="start_guest_login" state={part.state} />
                      )
                    }
                    if (isToolUIPart(part)) {
                      return <ToolCallBubble key={index} toolName={getToolName(part)} state={part.state} />
                    }
                    return null
                  })}
                </div>
                {message.role === "user" && (
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary flex items-center justify-center mt-0.5">
                    <User className="h-3.5 w-3.5 text-primary-foreground" />
                  </div>
                )}
              </div>
            ))}

            {interruptIsTokenVault && (
              <TokenVaultConsent
                interrupt={toolInterrupt}
                onFinish={() => toolInterrupt?.resume()}
                connectWidget={{
                  icon: <CalendarPlus className="h-5 w-5" />,
                  title: "Connect Google Calendar",
                  description: "Authorize HotelZero to add this booking to your calendar.",
                  action: { label: "Connect" },
                }}
              />
            )}

            {isLoading && messages[messages.length - 1]?.role === "user" && (
              <div className="flex gap-2">
                <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                  <Bot className="h-3.5 w-3.5 text-primary" />
                </div>
                <div className="bg-muted rounded-2xl px-3 py-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Thinking…
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t px-4 py-3 flex-shrink-0">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about hotels or make a booking…"
            disabled={isLoading}
            className="flex-1 text-sm"
          />
          <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </div>
    </div>
  )
}

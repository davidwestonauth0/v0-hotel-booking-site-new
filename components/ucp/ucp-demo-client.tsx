"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import {
  Bot,
  CheckCircle2,
  Compass,
  Hotel,
  KeyRound,
  Loader2,
  LogOut,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

interface UcpDemoClientProps {
  googleClientId: string
  initialError?: string
}

interface SessionState {
  connected: boolean
  mode?: "standard" | "streamlined" | "guest"
  claims?: Record<string, unknown>
  tokenPreview?: string
}

interface HotelItem {
  id: string
  name: string
  location: string
  rating: number
  priceFrom: number
  image_url?: string | null
  rooms?: Array<{
    id: string
    type: string
    price: number
    capacity: number
  }>
}

interface ChatMessage {
  id: string
  role: "assistant" | "user"
  text: string
  hotels?: HotelItem[]
  bookings?: Array<Record<string, unknown>>
  json?: unknown
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string
            callback: (resp: { credential?: string }) => void
          }) => void
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
        }
      }
    }
  }
}

function defaultDates() {
  const start = new Date()
  start.setDate(start.getDate() + 14)
  const end = new Date(start)
  end.setDate(end.getDate() + 2)
  return {
    checkIn: start.toISOString().slice(0, 10),
    checkOut: end.toISOString().slice(0, 10),
  }
}

export function UcpDemoClient({ googleClientId, initialError }: UcpDemoClientProps) {
  const [session, setSession] = useState<SessionState>({ connected: false })
  const [busy, setBusy] = useState(false)
  const [input, setInput] = useState("")
  const [googleIdToken, setGoogleIdToken] = useState<string | null>(null)
  const [inspectorTitle, setInspectorTitle] = useState("Session & Protocol State")
  const [inspectorData, setInspectorData] = useState<unknown>(null)
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const initial: ChatMessage[] = [
      {
        id: "welcome",
        role: "assistant",
        text: "Welcome to the HotelZero AI Travel Assistant (Auth for UCP). Connect an agent session on the right—or pick a quick prompt below—to test RFC 9728 discovery, OBO token exchange, and hotel booking.",
      },
    ]
    if (initialError) {
      initial.push({
        id: "init-err",
        role: "assistant",
        text: `Authorization error: ${initialError}`,
      })
    }
    return initial
  })

  const googleBtnRef = useRef<HTMLDivElement | null>(null)
  const chatEndRef = useRef<HTMLDivElement | null>(null)

  const pushMessage = (msg: Omit<ChatMessage, "id">) => {
    setMessages((prev) => [...prev, { ...msg, id: `${Date.now()}-${Math.random()}` }])
  }

  const refreshSession = async () => {
    try {
      const res = await fetch("/api/ucp-demo/token", { cache: "no-store" })
      const data = (await res.json()) as SessionState
      setSession(data)
      if (data.connected) {
        setInspectorTitle(`Active UCP Token (${data.mode})`)
        setInspectorData(data)
      }
    } catch {
      setSession({ connected: false })
    }
  }

  useEffect(() => {
    void refreshSession()
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // Load Google Identity Services button for Streamlined Account Linking
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return
    const renderGoogle = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return
      googleBtnRef.current.innerHTML = ""
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (resp) => {
          if (resp.credential) {
            setGoogleIdToken(resp.credential)
            setInspectorTitle("Google ID Token Captured")
            setInspectorData({ tokenPreview: `${resp.credential.slice(0, 32)}…` })
            pushMessage({
              role: "assistant",
              text: "Google ID token received. Use the Check, Get, or Create intent buttons on the right to run Streamlined Account Linking via jwt-bearer.",
            })
          }
        },
      })
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "medium",
        width: 260,
      })
    }

    if (window.google?.accounts?.id) {
      renderGoogle()
      return
    }
    const script = document.createElement("script")
    script.src = "https://accounts.google.com/gsi/client"
    script.async = true
    script.defer = true
    script.onload = renderGoogle
    document.head.appendChild(script)
  }, [googleClientId])

  const runDiscovery = async () => {
    setBusy(true)
    pushMessage({ role: "user", text: "Run RFC 9728 UCP discovery" })
    try {
      const res = await fetch("/api/ucp-demo/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discovery" }),
      })
      const data = await res.json()
      setInspectorTitle("RFC 9728 Discovery Response")
      setInspectorData(data)
      pushMessage({
        role: "assistant",
        text: `Protected resource returned HTTP ${data.challengeStatus} with a WWW-Authenticate challenge pointing to the UCP metadata document.`,
        json: data,
      })
    } finally {
      setBusy(false)
    }
  }

  const runBrowseHotels = async () => {
    setBusy(true)
    pushMessage({ role: "user", text: "Show featured UK hotels" })
    try {
      const res = await fetch("/api/ucp-demo/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "hotels" }),
      })
      const { data } = (await res.json()) as { data?: HotelItem[] }
      const hotels = Array.isArray(data) ? data : []
      setInspectorTitle("Catalog Hotels")
      setInspectorData(hotels)
      pushMessage({
        role: "assistant",
        text:
          hotels.length > 0
            ? `Found ${hotels.length} featured hotels. Click "Book Room" on any hotel to place a UCP booking.`
            : "No hotels returned from catalog.",
        hotels,
      })
    } finally {
      setBusy(false)
    }
  }

  const runListBookings = async () => {
    setBusy(true)
    pushMessage({ role: "user", text: "Show my existing bookings" })
    try {
      const res = await fetch("/api/ucp-demo/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "orders" }),
      })
      const body = await res.json()
      setInspectorTitle(`GET /api/ucp/orders (HTTP ${res.status})`)
      setInspectorData(body)
      if (!res.ok) {
        pushMessage({
          role: "assistant",
          text: body.error || `Request failed with HTTP ${res.status}. Connect an account first.`,
          json: body,
        })
      } else {
        const list = Array.isArray(body.data?.bookings)
          ? body.data.bookings
          : Array.isArray(body.data?.data)
            ? body.data.data
            : Array.isArray(body.data)
              ? body.data
              : []
        pushMessage({
          role: "assistant",
          text: `Retrieved ${list.length} booking${list.length === 1 ? "" : "s"} via OBO token exchange.`,
          bookings: list,
          json: list.length === 0 ? body.data : undefined,
        })
      }
    } finally {
      setBusy(false)
    }
  }

  const runBookHotel = async (hotel: HotelItem) => {
    const room = hotel.rooms?.[0]
    if (!room) {
      pushMessage({ role: "assistant", text: `No rooms available for ${hotel.name}.` })
      return
    }
    const { checkIn, checkOut } = defaultDates()
    setBusy(true)
    pushMessage({
      role: "user",
      text: `Book ${room.type} at ${hotel.name} (${checkIn} → ${checkOut})`,
    })
    try {
      const res = await fetch("/api/ucp-demo/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          payload: {
            hotelId: hotel.id,
            roomId: room.id,
            checkIn,
            checkOut,
            guests: 2,
            guestName: String(session.claims?.name || "UCP Demo Guest"),
            guestEmail: String(session.claims?.email || "guest@example.com"),
          },
        }),
      })
      const body = await res.json()
      setInspectorTitle(`POST /api/ucp/checkout (HTTP ${res.status})`)
      setInspectorData(body)
      if (!res.ok) {
        pushMessage({
          role: "assistant",
          text: body.error || `Booking failed (HTTP ${res.status}). Connect a shopper or guest token first.`,
          json: body,
        })
      } else {
        pushMessage({
          role: "assistant",
          text: `Booking confirmed for ${hotel.name} (${room.type}, ${checkIn} → ${checkOut})!`,
          json: body.data,
        })
      }
    } finally {
      setBusy(false)
    }
  }

  const runGuestToken = async () => {
    setBusy(true)
    try {
      const res = await fetch("/api/ucp-demo/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "guest" }),
      })
      const data = await res.json()
      setInspectorTitle(`Guest M2M Token (HTTP ${res.status})`)
      setInspectorData(data)
      if (res.ok && data.session) {
        setSession(data.session)
        pushMessage({
          role: "assistant",
          text: "Connected as Guest (M2M client_credentials). You can now place a guest booking.",
        })
      } else {
        pushMessage({ role: "assistant", text: `Guest token failed: ${data.error_description || data.error || res.status}` })
      }
    } finally {
      setBusy(false)
    }
  }

  const runStreamlined = async (intent: "check" | "get" | "create") => {
    if (!googleIdToken) return
    setBusy(true)
    try {
      const res = await fetch("/api/ucp-demo/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "streamlined", assertion: googleIdToken, intent }),
      })
      const data = await res.json()
      setInspectorTitle(`Streamlined Linking (${intent}) — HTTP ${res.status}`)
      setInspectorData(data)
      if (res.ok && data.session) {
        setSession(data.session)
        pushMessage({
          role: "assistant",
          text: `Streamlined Account Linking (${intent}) succeeded — agent now holds a user-scoped UCP token.`,
        })
      } else {
        pushMessage({
          role: "assistant",
          text: `Streamlined (${intent}) returned HTTP ${res.status}: ${data.error_description || data.error || "see inspector"}`,
        })
      }
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    setBusy(true)
    try {
      await fetch("/api/ucp-demo/token", { method: "DELETE" })
      setSession({ connected: false })
      setInspectorTitle("Disconnected")
      setInspectorData({ connected: false })
      pushMessage({ role: "assistant", text: "Cleared stored UCP agent token." })
    } finally {
      setBusy(false)
    }
  }

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = input.trim().toLowerCase()
    if (!q || busy) return
    setInput("")
    if (q.includes("discover") || q.includes("metadata") || q.includes("9728")) {
      void runDiscovery()
    } else if (q.includes("booking") || q.includes("order") || q.includes("reservation")) {
      void runListBookings()
    } else {
      void runBrowseHotels()
    }
  }

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              HotelZero AI Travel Assistant · Auth for UCP
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Interactive harness for RFC 9728 discovery, Standard &amp; Streamlined Account Linking,
            Guest M2M checkout, and RFC 8693 OBO token exchange.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {session.connected ? (
            <>
              <Badge variant="default" className="gap-1.5 py-1 px-3">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected ({session.mode})
              </Badge>
              <Button variant="outline" size="sm" onClick={disconnect} disabled={busy}>
                <LogOut className="h-4 w-4 mr-1.5" />
                Disconnect
              </Button>
            </>
          ) : (
            <Badge variant="secondary" className="py-1 px-3">
              Not connected
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Chat Assistant */}
        <Card className="lg:col-span-7 flex flex-col h-[680px] overflow-hidden">
          <div className="border-b px-4 py-3 flex flex-wrap gap-2 bg-muted/30">
            <Button variant="outline" size="sm" onClick={runDiscovery} disabled={busy}>
              <Compass className="h-3.5 w-3.5 mr-1.5" />
              1. UCP Discovery
            </Button>
            <Button variant="outline" size="sm" onClick={runBrowseHotels} disabled={busy}>
              <Hotel className="h-3.5 w-3.5 mr-1.5" />
              2. Browse Hotels
            </Button>
            <Button variant="outline" size="sm" onClick={runListBookings} disabled={busy}>
              <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
              3. My Bookings (OBO)
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-lg px-4 py-3 text-sm space-y-3 ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {m.role === "assistant" && <Bot className="h-4 w-4 mt-0.5 shrink-0" />}
                    <p>{m.text}</p>
                  </div>

                  {m.hotels && m.hotels.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {m.hotels.map((hotel) => (
                        <div
                          key={hotel.id}
                          className="rounded-md border bg-card text-card-foreground p-3 space-y-2"
                        >
                          <div className="font-semibold text-sm">{hotel.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {hotel.location} · ★ {hotel.rating} · From £{hotel.priceFrom}/night
                          </div>
                          <Button
                            size="sm"
                            className="w-full"
                            disabled={busy}
                            onClick={() => runBookHotel(hotel)}
                          >
                            Book {hotel.rooms?.[0]?.type || "Room"}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.bookings && m.bookings.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {m.bookings.map((b, idx) => (
                        <div
                          key={String(b.id ?? idx)}
                          className="rounded-md border bg-card text-card-foreground p-3 text-xs space-y-1"
                        >
                          <div className="font-semibold">
                            Booking {String(b.id ?? `#${idx + 1}`)} ·{" "}
                            <span className="capitalize">{String(b.status ?? "confirmed")}</span>
                          </div>
                          <div className="text-muted-foreground">
                            {String(b.check_in ?? "")} → {String(b.check_out ?? "")} · £
                            {String(b.total_price ?? "")}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.json !== undefined && (
                    <pre className="rounded bg-background/80 p-2 text-xs overflow-x-auto max-h-48">
                      {JSON.stringify(m.json, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Running UCP request…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handlePromptSubmit} className="border-t p-3 flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Try "browse hotels", "my bookings", or "discovery"…'
              disabled={busy}
            />
            <Button type="submit" disabled={busy || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </Card>

        {/* Right: Auth Flows & Protocol Inspector */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-4 space-y-4">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Connect UCP Agent Session
            </h2>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                1. Standard Account Linking (Auth Code + PKCE)
              </p>
              <Button asChild className="w-full" size="sm">
                <a href="/api/ucp-demo/authorize">
                  <UserCheck className="h-4 w-4 mr-1.5" />
                  Link Account via Auth0
                </a>
              </Button>
            </div>

            <div className="border-t pt-3 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                2. Google Streamlined Account Linking (jwt-bearer)
              </p>
              {googleClientId ? (
                <>
                  <div ref={googleBtnRef} />
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {(["check", "get", "create"] as const).map((intent) => (
                      <Button
                        key={intent}
                        variant="outline"
                        size="sm"
                        disabled={busy || !googleIdToken}
                        onClick={() => runStreamlined(intent)}
                      >
                        {intent}
                      </Button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Set <code>NEXT_PUBLIC_UCP_DEMO_GOOGLE_CLIENT_ID</code> to enable Google
                  Streamlined Linking.
                </p>
              )}
            </div>

            <div className="border-t pt-3 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                3. Guest Checkout (M2M Client Credentials)
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                disabled={busy}
                onClick={runGuestToken}
              >
                Get Guest M2M Token
              </Button>
            </div>
          </Card>

          <Card className="p-4 space-y-2">
            <h2 className="font-semibold text-sm">{inspectorTitle}</h2>
            <pre className="rounded bg-muted p-3 text-xs overflow-auto max-h-72">
              {inspectorData
                ? JSON.stringify(inspectorData, null, 2)
                : JSON.stringify(session, null, 2)}
            </pre>
          </Card>
        </div>
      </div>
    </main>
  )
}

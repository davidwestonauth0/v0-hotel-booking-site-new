"use client"

import { useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { CheckCircle2, KeyRound, LogOut, RotateCcw, Hotel } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"

// A mock lobby touchscreen kiosk for checking in to, or checking out of, a
// HotelZero booking. Deliberately built for a device with NO keyboard and NO
// trust of its own — it never asks for a password or a typed code. Instead it
// authenticates via the OAuth Device Authorization Grant (RFC 8628): show a
// QR code, let the guest's own phone confirm it, then poll until that
// confirmation lands. lib/kiosk-device-flow.ts is the server-side half; that
// half and the /api/kiosk/device/* routes are mode-agnostic — only this
// file's UI/filtering differs between the two journeys.
//
// Every screen has an explicit way back to `idle` (or gets there
// automatically) — a kiosk has no browser back button a guest would reach
// for, and always needs to be ready for the NEXT guest.

type Mode = "checkin" | "checkout"

interface BookingView {
  id: string
  guest_name: string
  check_in: string
  check_out: string
  guests: number
  status: string
  hotels: { name: string; location: string }
  rooms: { type: string }
}

type Screen =
  | { name: "idle" }
  | { name: "starting"; mode: Mode }
  | { name: "awaiting-scan"; mode: Mode; qrUrl: string; userCode: string }
  | { name: "loading-bookings"; mode: Mode }
  | { name: "bookings"; mode: Mode; bookings: BookingView[] }
  | { name: "confirm"; mode: Mode; bookings: BookingView[]; booking: BookingView }
  | { name: "complete"; mode: Mode }
  | { name: "error"; message: string }

const FLOW_COMPLETE_RESET_MS = 8000
const POLL_TIMEOUT_MS = 5 * 60 * 1000

// The ID token is already sent to this browser as part of the device-flow
// completion (same trust boundary as the access token — see the poll route's
// own comment), so decoding it client-side for a first-name greeting adds no
// new exposure.
function decodeFirstName(idToken: string | undefined): string | null {
  if (!idToken) return null
  try {
    const payloadB64 = idToken.split(".")[1]
    const normalized = payloadB64.replace(/-/g, "+").replace(/_/g, "/")
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4)
    const payload = JSON.parse(atob(padded)) as { given_name?: string; name?: string; nickname?: string }
    return payload.given_name || payload.name || payload.nickname || null
  } catch {
    return null
  }
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export function KioskApp() {
  const [screen, setScreen] = useState<Screen>({ name: "idle" })
  const [customerName, setCustomerName] = useState<string | null>(null)
  // Held in component state only — never localStorage/sessionStorage. This is
  // a shared device; nothing about one guest's session should survive for the
  // next person to walk up and find.
  const accessTokenRef = useRef<string | null>(null)
  const cancelledRef = useRef(false)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function stopPolling() {
    cancelledRef.current = true
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    pollTimerRef.current = null
  }

  function resetToIdle() {
    stopPolling()
    accessTokenRef.current = null
    setCustomerName(null)
    setScreen({ name: "idle" })
  }

  async function startFlow(mode: Mode) {
    setScreen({ name: "starting", mode })
    try {
      const res = await fetch("/api/kiosk/device/start", { method: "POST" })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || "Could not start")
      const data = body.data as {
        device_code: string
        user_code: string
        qr_uri: string
        interval: number
      }
      cancelledRef.current = false
      const intervalMs = Math.max(data.interval, 1) * 1000
      // Smart Link (qr_uri), not Auth0's verification_uri_complete directly —
      // see lib/kiosk-device-flow.ts's qr_uri comment for why.
      setScreen({ name: "awaiting-scan", mode, qrUrl: data.qr_uri, userCode: data.user_code })
      pollOnce(mode, data.device_code, intervalMs, Date.now() + POLL_TIMEOUT_MS)
    } catch (err) {
      setScreen({ name: "error", message: err instanceof Error ? err.message : "Could not start" })
    }
  }

  async function pollOnce(mode: Mode, deviceCode: string, intervalMs: number, deadline: number) {
    if (cancelledRef.current) return
    try {
      const res = await fetch("/api/kiosk/device/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_code: deviceCode }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || "Poll failed")
      const result = body.data as
        | { status: "pending" | "slow_down" }
        | { status: "expired" }
        | { status: "denied"; reason: string }
        | { status: "complete"; accessToken: string; idToken?: string }

      if (result.status === "complete") {
        if (cancelledRef.current) return
        accessTokenRef.current = result.accessToken
        setCustomerName(decodeFirstName(result.idToken))
        await loadBookings(mode)
        return
      }
      if (result.status === "expired") {
        setScreen({ name: "error", message: "That code expired — please start again." })
        return
      }
      if (result.status === "denied") {
        setScreen({ name: "error", message: result.reason || "Login was declined." })
        return
      }
      // pending or slow_down — back off a little more on slow_down, otherwise
      // keep the server-provided interval.
      const nextDelay = result.status === "slow_down" ? intervalMs + 2000 : intervalMs
      if (Date.now() >= deadline) {
        setScreen({ name: "error", message: "No scan received in time — please start again." })
        return
      }
      pollTimerRef.current = setTimeout(() => pollOnce(mode, deviceCode, nextDelay, deadline), nextDelay)
    } catch (err) {
      if (cancelledRef.current) return
      setScreen({ name: "error", message: err instanceof Error ? err.message : "Something went wrong" })
    }
  }

  async function loadBookings(mode: Mode) {
    setScreen({ name: "loading-bookings", mode })
    try {
      const token = accessTokenRef.current
      if (!token) throw new Error("Missing access token")
      // No DPoP proof — the device flow never presents one during
      // /oauth/token polling, and /api/bookings accepts plain Bearer tokens.
      const res = await fetch("/api/bookings", { headers: { Authorization: `Bearer ${token}` } })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error_description || body.error || "Could not load bookings")
      setScreen({ name: "bookings", mode, bookings: (body.bookings ?? []) as BookingView[] })
    } catch (err) {
      setScreen({ name: "error", message: err instanceof Error ? err.message : "Could not load your bookings" })
    }
  }

  function confirmAction(mode: Mode) {
    // Mocked — no booking-status mutation. This journey ends in a
    // confirmation screen, matching the "mock" scope of the feature.
    setScreen({ name: "complete", mode })
    setTimeout(resetToIdle, FLOW_COMPLETE_RESET_MS)
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-neutral-950 p-6">
      <div className="w-full max-w-md">
        {screen.name === "idle" && (
          <IdleScreen onStartCheckIn={() => startFlow("checkin")} onStartCheckOut={() => startFlow("checkout")} />
        )}
        {screen.name === "starting" && <CenteredSpinner label="Starting…" />}
        {screen.name === "awaiting-scan" && (
          <ScanScreen url={screen.qrUrl} userCode={screen.userCode} onCancel={resetToIdle} />
        )}
        {screen.name === "loading-bookings" && <CenteredSpinner label="Finding your bookings…" />}
        {screen.name === "bookings" && (
          <BookingsScreen
            mode={screen.mode}
            bookings={screen.bookings}
            customerName={customerName}
            onSelect={(booking) =>
              setScreen({ name: "confirm", mode: screen.mode, bookings: screen.bookings, booking })
            }
            onCancel={resetToIdle}
          />
        )}
        {screen.name === "confirm" && (
          <ConfirmScreen
            mode={screen.mode}
            booking={screen.booking}
            onConfirm={() => confirmAction(screen.mode)}
            onCancel={() => setScreen({ name: "bookings", mode: screen.mode, bookings: screen.bookings })}
          />
        )}
        {screen.name === "complete" && <CompleteScreen mode={screen.mode} />}
        {screen.name === "error" && <ErrorScreen message={screen.message} onRestart={resetToIdle} />}
      </div>
    </div>
  )
}

function KioskCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="bg-white">
      <CardContent className="flex flex-col items-center gap-6 py-10 text-center">{children}</CardContent>
    </Card>
  )
}

function IdleScreen({ onStartCheckIn, onStartCheckOut }: { onStartCheckIn: () => void; onStartCheckOut: () => void }) {
  return (
    <KioskCard>
      <Hotel className="size-16 text-neutral-700" />
      <div>
        <h1 className="text-2xl font-semibold">HotelZero Self Service</h1>
        <p className="mt-2 text-muted-foreground">
          Arriving or leaving? We&apos;ll pull up your booking in a moment.
        </p>
      </div>
      <div className="flex w-full flex-col gap-3">
        <Button size="lg" className="h-16 w-full text-lg" onClick={onStartCheckIn}>
          <KeyRound className="size-5" />
          Check in
        </Button>
        <Button size="lg" variant="outline" className="h-16 w-full text-lg" onClick={onStartCheckOut}>
          <LogOut className="size-5" />
          Check out
        </Button>
      </div>
    </KioskCard>
  )
}

function CenteredSpinner({ label }: { label: string }) {
  return (
    <KioskCard>
      <Spinner className="size-8" />
      <p className="text-muted-foreground">{label}</p>
    </KioskCard>
  )
}

function ScanScreen({ url, userCode, onCancel }: { url: string; userCode: string; onCancel: () => void }) {
  return (
    <KioskCard>
      <div>
        <h2 className="text-xl font-semibold">Scan to continue</h2>
        <p className="mt-2 text-muted-foreground">Open your phone&apos;s camera and scan this code to sign in.</p>
      </div>
      <div className="rounded-lg border bg-white p-4">
        <QRCodeSVG value={url} size={220} />
      </div>
      <div>
        <p className="text-sm text-muted-foreground">Can&apos;t scan? Enter this code instead:</p>
        <p className="mt-1 font-mono text-2xl font-semibold tracking-widest">{userCode}</p>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        Waiting for your phone…
      </div>
      <Button size="lg" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </KioskCard>
  )
}

function BookingsScreen({
  mode,
  bookings,
  customerName,
  onSelect,
  onCancel,
}: {
  mode: Mode
  bookings: BookingView[]
  customerName: string | null
  onSelect: (booking: BookingView) => void
  onCancel: () => void
}) {
  // Check-in applies to stays that haven't started; check-out to stays that
  // have. Cancelled bookings are never actionable. Dates are YYYY-MM-DD, so
  // lexicographic comparison against today's local date is safe.
  const today = new Date().toLocaleDateString("en-CA")
  const eligible = bookings.filter((b) => {
    if (b.status === "cancelled") return false
    return mode === "checkin" ? b.check_out >= today && b.check_in >= today : b.check_in <= today && b.check_out >= today
  })
  const verb = mode === "checkin" ? "check in" : "check out"

  return (
    <div className="space-y-4">
      <KioskCard>
        <h2 className="text-xl font-semibold">
          {customerName ? `Hi ${customerName}, select a booking to ${verb}` : `Select a booking to ${verb}`}
        </h2>
      </KioskCard>
      {eligible.length === 0 ? (
        <KioskCard>
          <p className="text-muted-foreground">
            No bookings on your account are available to {verb} today.
          </p>
        </KioskCard>
      ) : (
        <div className="space-y-3">
          {eligible.map((booking) => (
            <Card key={booking.id} className="bg-white">
              <CardContent className="flex items-center justify-between gap-4 py-4">
                <div className="text-left">
                  <p className="font-medium">{booking.hotels.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {booking.rooms.type} · {formatDate(booking.check_in)} – {formatDate(booking.check_out)}
                  </p>
                </div>
                <Button size="lg" variant="outline" onClick={() => onSelect(booking)}>
                  {mode === "checkin" ? "Check in" : "Check out"}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {/* "secondary" gives this a real background/text color at rest on the
          dark page — "ghost" has none and was invisible until hovered. */}
      <Button size="lg" variant="secondary" className="w-full" onClick={onCancel}>
        Done
      </Button>
    </div>
  )
}

function ConfirmScreen({
  mode,
  booking,
  onConfirm,
  onCancel,
}: {
  mode: Mode
  booking: BookingView
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <KioskCard>
      <h2 className="text-xl font-semibold">{mode === "checkin" ? "Confirm check-in" : "Confirm check-out"}</h2>
      <p className="text-muted-foreground">
        {mode === "checkin" ? "Check in to" : "Check out of"}{" "}
        <span className="font-medium text-foreground">{booking.hotels.name}</span> ({booking.rooms.type})?
      </p>
      <div className="grid w-full grid-cols-2 gap-3">
        <Button size="lg" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="lg" onClick={onConfirm}>
          {mode === "checkin" ? "Yes, check in" : "Yes, check out"}
        </Button>
      </div>
    </KioskCard>
  )
}

function CompleteScreen({ mode }: { mode: Mode }) {
  return (
    <KioskCard>
      <CheckCircle2 className="size-16 text-green-600" />
      <div>
        <h2 className="text-xl font-semibold">{mode === "checkin" ? "You're checked in" : "You're checked out"}</h2>
        <p className="mt-2 text-muted-foreground">
          {mode === "checkin"
            ? "Please collect your room key from reception."
            : "Please leave your key card at reception. Thanks for staying with us."}
        </p>
      </div>
    </KioskCard>
  )
}

function ErrorScreen({ message, onRestart }: { message: string; onRestart: () => void }) {
  return (
    <KioskCard>
      <p className="text-destructive">{message}</p>
      <Button size="lg" variant="outline" onClick={onRestart}>
        <RotateCcw className="size-4" />
        Start over
      </Button>
    </KioskCard>
  )
}

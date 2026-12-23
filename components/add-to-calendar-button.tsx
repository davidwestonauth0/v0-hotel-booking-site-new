"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { CalendarPlus, Check, Loader2 } from "lucide-react"

export function AddToCalendarButton({
  bookingId,
  alreadyAdded,
  size = "sm",
  returnTo,
}: {
  bookingId: string
  alreadyAdded: boolean
  size?: "sm" | "default" | "lg"
  returnTo?: string
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    alreadyAdded ? "done" : "idle",
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleClick = async () => {
    setStatus("loading")
    setErrorMessage(null)

    const params = new URLSearchParams(window.location.search)
    const justConnected = params.get("ca_connected") === "google-oauth2"

    try {
      const response = await fetch("/api/calendar/add-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: bookingId,
          just_connected: justConnected,
          return_to: returnTo,
        }),
      })
      const data = await response.json()

      if (data.code === "REAUTH_REQUIRED" && data.reauth_url) {
        window.location.href = data.reauth_url
        return
      }

      if (data.connected === false && data.connect_url) {
        if (justConnected) {
          throw new Error(
            data.error ||
              "Google account was just connected, but Token Vault still couldn't issue a token. Check server logs.",
          )
        }
        window.location.href = data.connect_url
        return
      }

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to add to calendar")
      }

      setStatus("done")
    } catch (err) {
      setStatus("error")
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to add to calendar",
      )
    }
  }

  if (status === "done") {
    return (
      <Button variant="outline" size={size} disabled className="gap-1.5">
        <Check className="w-4 h-4" />
        Added to calendar
      </Button>
    )
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <Button
        variant="outline"
        size={size}
        onClick={handleClick}
        disabled={status === "loading"}
        className="gap-1.5"
      >
        {status === "loading" ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <CalendarPlus className="w-4 h-4" />
        )}
        {status === "error" ? "Try again" : "Add to calendar"}
      </Button>
      {errorMessage && (
        <p className="text-xs text-destructive max-w-xs text-center">
          {errorMessage}
        </p>
      )}
    </div>
  )
}

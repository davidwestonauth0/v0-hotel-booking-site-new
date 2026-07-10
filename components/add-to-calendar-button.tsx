"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { CalendarPlus, Check, Loader2 } from "lucide-react"

export function AddToCalendarButton({ bookingId, alreadyAdded }: { bookingId: string; alreadyAdded: boolean }) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(alreadyAdded ? "done" : "idle")

  const handleClick = async () => {
    setStatus("loading")
    try {
      const response = await fetch("/api/calendar/add-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: bookingId }),
      })
      const data = await response.json()

      if (data.connected === false) {
        window.location.href = data.connect_url
        return
      }
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to add to calendar")
      }
      setStatus("done")
    } catch {
      setStatus("error")
    }
  }

  if (status === "done") {
    return (
      <Button variant="outline" size="sm" disabled className="gap-1.5">
        <Check className="w-4 h-4" />
        Added to calendar
      </Button>
    )
  }

  return (
    <Button variant="outline" size="sm" onClick={handleClick} disabled={status === "loading"} className="gap-1.5">
      {status === "loading" ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />}
      {status === "error" ? "Try again" : "Add to calendar"}
    </Button>
  )
}

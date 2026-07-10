"use client"

import { useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface HotelDateSelectorProps {
  checkIn?: string
  checkOut?: string
  guests?: string
}

export function HotelDateSelector({ checkIn, checkOut, guests }: HotelDateSelectorProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [localCheckIn, setLocalCheckIn] = useState(checkIn || "")
  const [localCheckOut, setLocalCheckOut] = useState(checkOut || "")
  const [localGuests, setLocalGuests] = useState(guests || "2")

  const handleApply = () => {
    const params = new URLSearchParams({
      checkIn: localCheckIn,
      checkOut: localCheckOut,
      guests: localGuests,
    })
    router.push(`${pathname}?${params.toString()}`)
  }

  return (
    <div className="mt-3 p-4 bg-card border rounded-lg flex flex-wrap items-end gap-4">
      <div className="space-y-1">
        <Label htmlFor="hotel-check-in" className="text-xs">
          Check-in
        </Label>
        <Input
          id="hotel-check-in"
          type="date"
          value={localCheckIn}
          onChange={(e) => setLocalCheckIn(e.target.value)}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="hotel-check-out" className="text-xs">
          Check-out
        </Label>
        <Input
          id="hotel-check-out"
          type="date"
          value={localCheckOut}
          min={localCheckIn || undefined}
          onChange={(e) => setLocalCheckOut(e.target.value)}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="hotel-guests" className="text-xs">
          Guests
        </Label>
        <Select value={localGuests} onValueChange={setLocalGuests}>
          <SelectTrigger id="hotel-guests" className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">1 Guest</SelectItem>
            <SelectItem value="2">2 Guests</SelectItem>
            <SelectItem value="3">3 Guests</SelectItem>
            <SelectItem value="4">4 Guests</SelectItem>
            <SelectItem value="5">5+ Guests</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Button onClick={handleApply} className="font-semibold">
        Update dates
      </Button>
    </div>
  )
}

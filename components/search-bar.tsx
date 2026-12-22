"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Calendar, Users } from "lucide-react"

interface SearchBarProps {
  initialDestination?: string
  initialCheckIn?: string
  initialCheckOut?: string
  initialGuests?: string
}

export function SearchBar({
  initialDestination = "",
  initialCheckIn = "",
  initialCheckOut = "",
  initialGuests = "2",
}: SearchBarProps) {
  const router = useRouter()
  const [destination, setDestination] = useState(initialDestination)
  const [checkIn, setCheckIn] = useState(initialCheckIn)
  const [checkOut, setCheckOut] = useState(initialCheckOut)
  const [guests, setGuests] = useState(initialGuests)

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const params = new URLSearchParams()
    const trimmed = destination.trim()
    if (trimmed) params.set("destination", trimmed)
    if (checkIn) params.set("checkIn", checkIn)
    if (checkOut) params.set("checkOut", checkOut)
    if (guests) params.set("guests", guests)
    router.push(`/search?${params.toString()}`)
  }

  return (
    <form
      onSubmit={handleSearch}
      role="search"
      className="bg-card p-6 rounded-xl shadow-lg max-w-4xl mx-auto"
    >
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="space-y-2">
          <Label htmlFor="destination" className="text-sm font-medium">
            Destination
          </Label>
          <Input
            id="destination"
            name="destination"
            type="search"
            placeholder="City, region, or hotel"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="w-full"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="check-in" className="text-sm font-medium flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Check-in
          </Label>
          <Input
            id="check-in"
            name="checkIn"
            type="date"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            className="w-full"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="check-out" className="text-sm font-medium flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Check-out
          </Label>
          <Input
            id="check-out"
            name="checkOut"
            type="date"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="guests" className="text-sm font-medium flex items-center gap-2">
            <Users className="w-4 h-4" />
            Guests
          </Label>
          <select
            id="guests"
            name="guests"
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
            className="border-input bg-card h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          >
            <option value="1">1 Guest</option>
            <option value="2">2 Guests</option>
            <option value="3">3 Guests</option>
            <option value="4">4 Guests</option>
            <option value="5">5+ Guests</option>
          </select>
        </div>

        <div className="flex items-end">
          <Button type="submit" className="w-full h-10 font-semibold">
            Search
          </Button>
        </div>
      </div>
    </form>
  )
}

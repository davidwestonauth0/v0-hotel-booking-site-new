"use client"

import { useEffect } from "react"
import { useSessionUser } from "@/components/session-user-provider"
import { recordBrowsingCity } from "@/lib/anon-session-client"

/**
 * Fires recordBrowsingCity() whenever a logged-out visitor browses a city
 * (either via /search?destination=... or a /hotels/[id] detail page).
 * No-ops when the user is already authenticated.
 */
export function RecordBrowsingCity({ city }: { city?: string | null }) {
  const { user } = useSessionUser()

  useEffect(() => {
    if (user || !city) return
    recordBrowsingCity(city)
  }, [user, city])

  return null
}

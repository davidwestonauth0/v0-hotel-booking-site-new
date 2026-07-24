"use client"

import { useEffect, useRef } from "react"
import { useUser } from "@auth0/nextjs-auth0"
import { endAnonymousSession, getStoredAnonymousSessionToken, syncAnonymousSession } from "@/lib/anon-session-client"

// Establishes a guest's Auth0 anonymous session as early as possible (so it
// exists even for visitors who never click "Book Now"), and ends it once
// they're authenticated — Auth0 doesn't auto-invalidate it on login, and the
// session token lives in localStorage, which only client-side code can read.
export function AnonymousSessionInit() {
  const { user, isLoading } = useUser()
  const initialized = useRef(false)

  useEffect(() => {
    if (isLoading) return

    if (user) {
      if (getStoredAnonymousSessionToken()) {
        endAnonymousSession()
      }
      return
    }

    if (!initialized.current) {
      initialized.current = true
      syncAnonymousSession()
    }
  }, [user, isLoading])

  return null
}

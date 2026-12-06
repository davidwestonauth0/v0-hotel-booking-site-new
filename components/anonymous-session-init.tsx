"use client"

import { useEffect, useRef } from "react"
import { useUser } from "@auth0/nextjs-auth0"
import { endAnonymousSession, syncAnonymousSession } from "@/lib/anon-session-client"

// Establishes a guest's Auth0 anonymous session as early as possible (so it
// exists even for visitors who never click "Book Now"). Once authenticated,
// @auth0/nextjs-auth0 (>=4.33.0) automatically clears the httpOnly auth0_anon
// cookie on login; we still call endAnonymousSession() to clear our local
// metadata cache and ensure clean state.
export function AnonymousSessionInit() {
  const { user, isLoading } = useUser()
  const initialized = useRef(false)
  const cleanedUp = useRef(false)

  useEffect(() => {
    if (isLoading) return

    if (user) {
      if (!cleanedUp.current) {
        cleanedUp.current = true
        void endAnonymousSession()
      }
      return
    }

    cleanedUp.current = false
    if (!initialized.current) {
      initialized.current = true
      void syncAnonymousSession()
    }
  }, [user, isLoading])

  return null
}

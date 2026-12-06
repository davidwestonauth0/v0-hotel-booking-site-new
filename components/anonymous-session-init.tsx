"use client"

import { useEffect, useRef } from "react"
import { endAnonymousSession, syncAnonymousSession } from "@/lib/anon-session-client"

export function AnonymousSessionInit({ isAuthenticated }: { isAuthenticated: boolean }) {
  const initialized = useRef(false)
  const cleanedUp = useRef(false)

  useEffect(() => {
    if (isAuthenticated) {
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
  }, [isAuthenticated])

  return null
}

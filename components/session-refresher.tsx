"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useSessionUser } from "@/components/session-user-provider"

// The root layout's auth0.getSession() call isn't re-run by Next.js when
// navigating between sibling pages, so a session killed elsewhere (e.g.
// Auth0 Back-Channel Logout) doesn't show up until something forces the
// layout to refetch. Re-check when the tab regains focus.
//
// Deliberately does NOT call router.refresh() unconditionally: that re-fetches
// the current page's RSC payload, and pages like /bookings and /profile
// server-redirect to /auth/login for step-up. A redirect inside that fetch is
// followed cross-origin to Auth0's /authorize and fails with a CORS error
// (and can restart step-up just because the tab regained focus, e.g. after
// approving an MFA push on another device). Instead, ask the SDK's
// /auth/profile endpoint whether a session still exists, and only refresh
// when that no longer matches what the layout rendered.
export function SessionRefresher() {
  const router = useRouter()
  const { user } = useSessionUser()
  const hadUserRef = useRef(Boolean(user))
  hadUserRef.current = Boolean(user)
  const inFlightRef = useRef(false)

  useEffect(() => {
    async function check() {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const res = await fetch("/auth/profile", { cache: "no-store", credentials: "same-origin" })
        if (res.ok !== hadUserRef.current) router.refresh()
      } catch {
        // Network blip — leave the UI as is.
      } finally {
        inFlightRef.current = false
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check()
    }
    window.addEventListener("focus", check)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("focus", check)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [router])

  return null
}

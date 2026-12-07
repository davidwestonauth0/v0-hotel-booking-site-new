"use client"

import Link from "next/link"
import { useSessionUser as useUser } from "@/components/session-user-provider"
import { Button } from "@/components/ui/button"
import { Hotel, User } from "lucide-react"

export function Header() {
  const { user, isLoading } = useUser()

  return (
    <header className="border-b bg-card">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-foreground">
            <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
              <Hotel className="w-6 h-6 text-primary-foreground" />
            </div>
            <span>HotelZero</span>
          </Link>

          <nav className="flex items-center gap-4">
            <Link href="/" className="text-foreground hover:text-primary transition-colors">
              Hotels
            </Link>

            {!isLoading && (
              <>
                {user ? (
                  /* --- LOGGED IN STATE --- */
                  <>
                    <Link href="/bookings" className="text-foreground hover:text-primary transition-colors">
                      My Bookings
                    </Link>

                    <Link href="/profile" className="text-foreground hover:text-primary transition-colors">
                      Profile
                    </Link>

                    <Button variant="outline" size="sm" onClick={() => (window.location.href = "/auth/logout")}>
                      Sign Out
                    </Button>

                    {/* Nested Check for Org ID */}
                    {/* Plain <a> — /auth/login is handled by the Auth0 SDK
                        middleware and returns a redirect straight to
                        /authorize. A Next.js <Link> would prefetch this on
                        every page load (it's not a real page) and trigger
                        that redirect in the background, and on click it
                        would soft-fetch the RSC payload and swallow the
                        redirect entirely. */}
                    {user.org_id ? (
                      <Button asChild size="sm" className="gap-2">
                        <a href={`/auth/login?organization=${user.org_id}&scope=myprofile openid profile email offline_access hotels:read hotels:write`}>
                          <User className="w-4 h-4" />
                          {user.name}
                        </a>
                      </Button>
                    ) : (
                      <Button asChild size="sm" className="gap-2">
                        <a href={`/auth/login?ext-skip=true&scope=myprofile openid profile email offline_access hotels:read hotels:write`}>
                          <User className="w-4 h-4" />
                          {user.name}
                        </a>
                      </Button>
                    )}
                  </>
                ) : (
                  /* --- LOGGED OUT STATE --- */
                  <>
                    <Button asChild variant="outline" size="sm">
                      <a href="/auth/login">Sign In</a>
                    </Button>
                    <Button asChild size="sm">
                      <a href="/auth/login?screen_hint=signup">Sign Up</a>
                    </Button>
                  </>
                )}
              </>
            )}
          </nav>
        </div>
      </div>
    </header>
  )
}
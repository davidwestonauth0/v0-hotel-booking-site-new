"use client"
//test
import Link from "next/link"
import { useUser } from "@auth0/nextjs-auth0"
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
                  <>
                    <Link href="/bookings" className="text-foreground hover:text-primary transition-colors">
                      My Bookings
                    </Link>
                    <Button variant="outline" size="sm" onClick={() => (window.location.href = "/auth/logout")}>
                      Sign Out
                    </Button>
                    <Link href="/auth/login?scope=myprofile openid profile email">
                      <Button size="sm" className="gap-2">
                        <User className="w-4 h-4" />
                        {user.name}
                      </Button>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href="/auth/login">
                      <Button variant="outline" size="sm">
                        Sign In
                      </Button>
                    </Link>
                    <Link href="/auth/login?screen_hint=signup">
                      <Button size="sm">Sign Up</Button>
                    </Link>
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

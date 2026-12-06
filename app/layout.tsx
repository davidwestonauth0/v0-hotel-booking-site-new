import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { Auth0Provider } from "@auth0/nextjs-auth0/client"
import { auth0 } from "@/lib/auth0"
import { AgentDialog } from "@/components/agent/agent-dialog"
import { AnonymousSessionInit } from "@/components/anonymous-session-init"
import { GuestSessionDebug } from "@/components/guest-session-debug"
import { AuthenticatedSessionDebug } from "@/components/authenticated-session-debug"
import "./globals.css"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "HotelZero - Find Your Perfect Hotel",
  description: "Book quality hotels across the UK with HotelZero",
  generator: "v0.app",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await auth0.getSession()
  const isAuthenticated = Boolean(session?.user)

  return (
    <html lang="en">
      <body className={`${inter.className} font-sans antialiased`}>
        <Auth0Provider user={session?.user}>
          {children}
          <AgentDialog />
          {isAuthenticated && <AuthenticatedSessionDebug />}
          <AnonymousSessionInit isAuthenticated={isAuthenticated} />
          <GuestSessionDebug isAuthenticated={isAuthenticated} />
        </Auth0Provider>
      </body>
    </html>
  )
}

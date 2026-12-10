import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { auth0 } from "@/lib/auth0"
import { SessionUserProvider } from "@/components/session-user-provider"
import { SessionRefresher } from "@/components/session-refresher"
import { AgentDialog } from "@/components/agent/agent-dialog"
import { AnonymousSessionInit } from "@/components/anonymous-session-init"
import { GuestSessionDebug } from "@/components/guest-session-debug"
import { AuthenticatedSessionDebug } from "@/components/authenticated-session-debug"
import { ProviderToggleDebug } from "@/components/provider-toggle-debug"
import { ConnectionConfigDebug } from "@/components/connection-config-debug"
import { PoppyContextDebug } from "@/components/poppy-context-debug"
import "./globals.css"

export const dynamic = "force-dynamic"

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
  let session = null
  try {
    session = await auth0?.getSession()
  } catch {
    session = null
  }
  const user = session?.user ?? null
  const isAuthenticated = Boolean(user)

  return (
    <html lang="en">
      <body className={`${inter.className} font-sans antialiased`}>
        <SessionUserProvider user={user}>
          <SessionRefresher />
          {children}
          <AgentDialog />
          {isAuthenticated && <AuthenticatedSessionDebug />}
          <AnonymousSessionInit isAuthenticated={isAuthenticated} />
          <GuestSessionDebug isAuthenticated={isAuthenticated} />
          <ProviderToggleDebug />
          <ConnectionConfigDebug />
          <PoppyContextDebug />
        </SessionUserProvider>
      </body>
    </html>
  )
}

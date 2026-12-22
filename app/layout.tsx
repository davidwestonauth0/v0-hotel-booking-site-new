import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { auth0, extractActorClaim } from "@/lib/auth0"
import { SessionUserProvider } from "@/components/session-user-provider"
import { SessionRefresher } from "@/components/session-refresher"
import { AgentDialog } from "@/components/agent/agent-dialog"
import { AnonymousSessionInit } from "@/components/anonymous-session-init"
import { GuestSessionDebug } from "@/components/guest-session-debug"
import { AuthenticatedSessionDebug } from "@/components/authenticated-session-debug"
import { ProviderToggleDebug } from "@/components/provider-toggle-debug"
import { ConnectionConfigDebug } from "@/components/connection-config-debug"
import { PoppyContextDebug } from "@/components/poppy-context-debug"
import { AadResultLogger } from "@/components/aad-result-logger"
import { ImpersonationBanner } from "@/components/admin/impersonation-banner"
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

  let isPoppyAgent = false
  try {
    const poppy = auth0 ? await auth0.poppy.getContext() : null
    isPoppyAgent = poppy?.kind === "agent"
  } catch {
    isPoppyAgent = false
  }

  const user = session?.user ?? null
  const isAuthenticated = Boolean(user)

  // Present on a delegated Session Delegation / impersonation session, never
  // on a normal login. Exclude Poppy agent sessions, which also carry `act`.
  const actingAs = !isPoppyAgent ? extractActorClaim(session) : undefined

  return (
    <html lang="en">
      <head>
        {/* Auth0 Agent Detection — identifies AI agents/bots/automated browsers.
            Advisory client-side signal only; real enforcement belongs in the
            AAD dashboard's policy or a server-side check against the event id. */}
        <script
          async
          src="https://aad-edge.demotime.dev/v1/a.js"
          data-key="aad_pk_51ARG6R0TA9omP73j3Gav7"
        />
      </head>
      <body className={`${inter.className} font-sans antialiased`}>
        <SessionUserProvider user={user} isPoppyAgent={isPoppyAgent}>
          <SessionRefresher />
          {actingAs && (
            <ImpersonationBanner
              targetName={String(user?.name || user?.email || "this user")}
              actorEmail={typeof actingAs.email === "string" ? actingAs.email : undefined}
            />
          )}
          {children}
          <AgentDialog />
          {isAuthenticated && <AuthenticatedSessionDebug />}
          <AnonymousSessionInit isAuthenticated={isAuthenticated} />
          <GuestSessionDebug isAuthenticated={isAuthenticated} />
          <ProviderToggleDebug />
          <ConnectionConfigDebug />
          <PoppyContextDebug />
          <AadResultLogger />
        </SessionUserProvider>
      </body>
    </html>
  )
}

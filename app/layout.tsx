import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { Auth0Provider } from "@auth0/nextjs-auth0/client";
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


export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
    <Auth0Provider>
<body className={`${inter.className} font-sans antialiased`}>
        {children}
        <AgentDialog />
        <AuthenticatedSessionDebug />
        <AnonymousSessionInit />
        <GuestSessionDebug />
      </body>
      </Auth0Provider>
    </html>
  )
}

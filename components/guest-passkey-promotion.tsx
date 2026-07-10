"use client"

import { useState } from "react"
import { startRegistration } from "@simplewebauthn/browser"
import { Fingerprint, Loader2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

interface PasskeyStartData {
  auth_session: string
  authn_params_public_key: unknown
}

interface GuestPasskeyPromotionProps {
  email: string
  name?: string
  bookingId: string
}

export function GuestPasskeyPromotion({ email, name, bookingId }: GuestPasskeyPromotionProps) {
  const [state, setState] = useState<"idle" | "loading" | "done">("idle")
  const [error, setError] = useState<string | null>(null)

  async function createAccount() {
    setState("loading")
    setError(null)
    try {
      // Step 1: start passkey registration
      const startRes = await fetch("/api/auth/passkey/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name }),
      })
      const startBody = (await startRes.json()) as { data?: PasskeyStartData; error?: string }
      if (!startRes.ok || !startBody.data) {
        throw new Error(startBody.error ?? `Registration start failed (${startRes.status})`)
      }

      const { auth_session, authn_params_public_key } = startBody.data

      // Step 2: browser WebAuthn ceremony
      const credential = await startRegistration({
        optionsJSON: authn_params_public_key as Parameters<typeof startRegistration>[0]["optionsJSON"],
      })

      // Step 3: complete registration + get the session-transfer redirect
      const completeRes = await fetch("/api/auth/passkey/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auth_session,
          authn_response: credential,
          return_to: "/api/bookings/claim-guest",
        }),
      })
      const completeBody = (await completeRes.json()) as { redirect_url?: string; error?: string }
      if (!completeRes.ok || !completeBody.redirect_url) {
        throw new Error(completeBody.error ?? `Registration complete failed (${completeRes.status})`)
      }

      setState("done")
      // Step 4: native-to-web SSO — establish the Auth0 web session
      window.location.assign(completeBody.redirect_url)
    } catch (err) {
      setState("idle")
      const isCancel = err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError")
      setError(isCancel ? "Passkey cancelled" : err instanceof Error ? err.message : "Could not create account")
    }
  }

  if (state === "done") {
    return (
      <Card className="p-6 bg-primary/5 border-primary/20 mb-8">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Setting up your account…
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-6 bg-primary/5 border-primary/20 mb-8 text-left">
      <div className="flex items-start gap-4">
        <div className="rounded-full bg-primary/10 p-2 flex-shrink-0">
          <Fingerprint className="h-6 w-6 text-primary" />
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-bold text-foreground mb-1">Save your details with a passkey</h3>
          <p className="text-muted-foreground mb-4">
            Create a HotelZero account in one tap. Your booking{" "}
            <span className="font-semibold text-foreground">{bookingId}</span> will be saved to your account, and
            you can manage future bookings without a password.
          </p>
          {error && <p className="text-sm text-destructive mb-3">{error}</p>}
          <Button onClick={createAccount} disabled={state === "loading"} size="lg" className="gap-2 font-semibold">
            {state === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />}
            {state === "loading" ? "Creating account…" : "Create account with passkey"}
          </Button>
        </div>
      </div>
    </Card>
  )
}

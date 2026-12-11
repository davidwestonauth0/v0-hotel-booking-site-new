"use client"

import { useState } from "react"
import { Loader2, Mail } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { saveGuestProfile } from "@/app/checkout/actions"
import type { GuestProfile } from "@/lib/guest-profile"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"

interface InlineEmailOtpProps {
  email: string
  returnTo?: string
  onBeforeRedirect?: () => void
  /** Checkout details carried onto the new account at sign-up. */
  profile?: GuestProfile
}

type Step = "idle" | "sending" | "sent" | "verifying" | "done"

/** Sits directly under an email field: verify the email with an OTP to log in or register. */
export function InlineEmailOtp({ email, returnTo = "/checkout", onBeforeRedirect, profile }: InlineEmailOtpProps) {
  const [step, setStep] = useState<Step>("idle")
  const [authSession, setAuthSession] = useState<string | null>(null)
  const [code, setCode] = useState("")

  async function send() {
    if (!email.trim()) {
      toast.error("Please enter your email address")
      return
    }
    setStep("sending")
    try {
      if (profile) await saveGuestProfile(profile).catch(() => {})
      const res = await fetch("/api/auth/otp/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), allow_signup: true }),
      })
      const body = (await res.json()) as { data?: { auth_session: string }; error?: string }
      if (!res.ok || !body.data) throw new Error(body.error ?? `Could not send code (${res.status})`)
      setAuthSession(body.data.auth_session)
      setCode("")
      setStep("sent")
    } catch (err) {
      setStep("idle")
      toast.error(err instanceof Error ? err.message : "Could not send verification code")
    }
  }

  async function verify() {
    if (!authSession || code.length !== 6) return
    setStep("verifying")
    try {
      const res = await fetch("/api/auth/otp/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auth_session: authSession, otp: code, return_to: returnTo }),
      })
      const body = (await res.json()) as { redirect_url?: string; error?: string }
      if (!res.ok || !body.redirect_url) throw new Error(body.error ?? `Verification failed (${res.status})`)
      setStep("done")
      onBeforeRedirect?.()
      window.location.assign(body.redirect_url)
    } catch (err) {
      setStep("sent")
      toast.error(err instanceof Error ? err.message : "Could not verify code")
    }
  }

  if (step === "done") {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Signing you in…
      </div>
    )
  }

  if (step === "sent" || step === "verifying") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code we sent to <span className="font-medium text-foreground">{email}</span>
        </p>
        <InputOTP maxLength={6} value={code} onChange={setCode} disabled={step === "verifying"}>
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot key={i} index={i} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" onClick={verify} disabled={code.length !== 6 || step === "verifying"}>
            {step === "verifying" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & continue"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={send} disabled={step === "verifying"}>
            Resend
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setStep("idle")} disabled={step === "verifying"}>
            Cancel
          </Button>
        </div>
      </div>
    )
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={send} disabled={step === "sending"}>
      {step === "sending" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Mail className="h-4 w-4 mr-2" />}
      Verify your email with OTP to login or register
    </Button>
  )
}

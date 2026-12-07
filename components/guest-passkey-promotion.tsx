"use client"

import { useState } from "react"
import { Fingerprint, Loader2, Mail } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { usePasskeySignup, type PasskeySignupIdentifier } from "@/hooks/use-passkey-signup"

interface GuestPasskeyPromotionProps {
  email: string
  name?: string
  bookingId: string
}

type Step = "idle" | "otp-starting" | "otp-sent" | "otp-verifying" | "done"

const IDENTIFIER_LABEL: Record<PasskeySignupIdentifier, string> = {
  email: "email",
  phone: "phone",
}

export function GuestPasskeyPromotion({ email, name, bookingId }: GuestPasskeyPromotionProps) {
  const [step, setStep] = useState<Step>("idle")
  const [otpAuthSession, setOtpAuthSession] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState("")
  const [verificationCodes, setVerificationCodes] = useState<
    Partial<Record<PasskeySignupIdentifier, string>>
  >({})

  const passkey = usePasskeySignup({
    onSuccess: (redirectUrl) => {
      window.location.assign(redirectUrl)
    },
    onError: (message, kind) => {
      if (kind !== "cancelled") toast.error(message)
    },
  })

  function createAccountWithPasskey() {
    setVerificationCodes({})
    void passkey.start({ email, name, returnTo: "/api/bookings/claim-guest" })
  }

  async function sendOtpCode() {
    setStep("otp-starting")
    try {
      const res = await fetch("/api/auth/otp/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, allow_signup: true }),
      })
      const body = (await res.json()) as { data?: { auth_session: string }; error?: string }
      if (!res.ok || !body.data) {
        throw new Error(body.error ?? `Could not send code (${res.status})`)
      }
      setOtpAuthSession(body.data.auth_session)
      setStep("otp-sent")
    } catch (err) {
      setStep("idle")
      toast.error(err instanceof Error ? err.message : "Could not send verification code")
    }
  }

  async function verifyOtpCode() {
    if (!otpAuthSession || otpCode.length !== 6) return
    setStep("otp-verifying")
    try {
      const res = await fetch("/api/auth/otp/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auth_session: otpAuthSession, otp: otpCode }),
      })
      const body = (await res.json()) as { redirect_url?: string; error?: string }
      if (!res.ok || !body.redirect_url) {
        throw new Error(body.error ?? `Verification failed (${res.status})`)
      }
      setStep("done")
      window.location.assign(body.redirect_url)
    } catch (err) {
      setStep("otp-sent")
      toast.error(err instanceof Error ? err.message : "Could not verify code")
    }
  }

  if (step === "done" || passkey.status === "done") {
    return (
      <Card className="p-6 bg-primary/5 border-primary/20 mb-8">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Setting up your account…
        </div>
      </Card>
    )
  }

  const passkeyBusy = passkey.status === "starting" || passkey.status === "verifying"

  return (
    <Card className="p-6 bg-primary/5 border-primary/20 mb-8 text-left">
      <div className="flex items-start gap-4">
        <div className="rounded-full bg-primary/10 p-2 flex-shrink-0">
          <Fingerprint className="h-6 w-6 text-primary" />
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-bold text-foreground mb-1">Save your details</h3>
          <p className="text-muted-foreground mb-4">
            Create a HotelZero account. Your booking{" "}
            <span className="font-semibold text-foreground">{bookingId}</span> will be saved to your
            account so you can manage future stays.
          </p>

          {passkey.status === "awaiting-codes" ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                Enter the code{passkey.verificationRequired.length > 1 ? "s" : ""} we sent to
                confirm your{" "}
                {passkey.verificationRequired.map((id) => IDENTIFIER_LABEL[id]).join(" and ")}.
              </p>
              {passkey.verificationRequired.map((id) => (
                <InputOTP
                  key={id}
                  maxLength={6}
                  value={verificationCodes[id] ?? ""}
                  onChange={(val) => setVerificationCodes((prev) => ({ ...prev, [id]: val }))}
                  disabled={passkeyBusy}
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              ))}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => void passkey.submitCodes(verificationCodes)}
                  disabled={
                    passkeyBusy ||
                    passkey.verificationRequired.some(
                      (id) => (verificationCodes[id] ?? "").length !== 6,
                    )
                  }
                >
                  {passkeyBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Verify and create account"
                  )}
                </Button>
                <Button variant="ghost" size="sm" onClick={passkey.reset} disabled={passkeyBusy}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : step === "otp-sent" || step === "otp-verifying" ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                Enter the code we sent to{" "}
                <span className="font-medium text-foreground">{email}</span>
              </p>
              <InputOTP
                maxLength={6}
                value={otpCode}
                onChange={setOtpCode}
                disabled={step === "otp-verifying"}
              >
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={verifyOtpCode}
                  disabled={otpCode.length !== 6 || step === "otp-verifying"}
                >
                  {step === "otp-verifying" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Verify and create account"
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep("idle")}
                  disabled={step === "otp-verifying"}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                onClick={createAccountWithPasskey}
                disabled={passkeyBusy || step === "otp-starting"}
                className="gap-2 font-semibold"
              >
                {passkeyBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Fingerprint className="h-4 w-4" />
                )}
                {passkeyBusy ? "Creating account…" : "Create account with passkey"}
              </Button>
              <Button
                variant="outline"
                onClick={sendOtpCode}
                disabled={passkeyBusy || step === "otp-starting"}
                className="gap-2"
              >
                {step === "otp-starting" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                {step === "otp-starting" ? "Sending code…" : "Or verify your email instead"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

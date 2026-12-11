"use client"

import { useState } from "react"
import { startAuthentication } from "@simplewebauthn/browser"
import { Fingerprint, Loader2, LogIn, Mail, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { saveGuestProfile } from "@/app/checkout/actions"
import type { GuestProfile } from "@/lib/guest-profile"
import { usePasskeySignup, type PasskeySignupIdentifier } from "@/hooks/use-passkey-signup"

interface GuestLoginPromptProps {
  initialEmail?: string
  returnTo?: string
  /** Called right before any sign-in path navigates away (lets callers persist state). */
  onBeforeRedirect?: () => void
  /** Overrides the card heading/description and outer spacing — used by the agent chat. */
  title?: string
  description?: string
  className?: string
  /** Checkout details carried onto the new account at sign-up. */
  profile?: GuestProfile
}

type Step =
  | "idle"
  | "passkey-login"
  | "otp-email"
  | "otp-starting"
  | "otp-sent"
  | "otp-verifying"
  | "passkey-signup-email"
  | "done"

const IDENTIFIER_LABEL: Record<PasskeySignupIdentifier, string> = {
  email: "email",
  phone: "phone",
}

export function GuestLoginPrompt({
  initialEmail = "",
  returnTo = "/checkout",
  onBeforeRedirect,
  title = "Have an account or want faster checkout?",
  description = "Sign in or create an account with a passkey or email code — or fill in your details below to book as a guest.",
  className = "p-6 mb-6 bg-secondary/40 border-border",
  profile,
}: GuestLoginPromptProps) {
  const [step, setStep] = useState<Step>("idle")
  const [email, setEmail] = useState(initialEmail)
  const [otpAuthSession, setOtpAuthSession] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState("")
  const [verificationCodes, setVerificationCodes] = useState<
    Partial<Record<PasskeySignupIdentifier, string>>
  >({})

  const passkeySignup = usePasskeySignup({
    onSuccess: (redirectUrl) => {
      onBeforeRedirect?.()
      window.location.assign(redirectUrl)
    },
    onError: (message, kind) => {
      if (kind !== "cancelled") toast.error(message)
      if (kind === "cancelled") setStep("idle")
    },
  })

  async function signInWithPasskey() {
    setStep("passkey-login")
    try {
      const startRes = await fetch("/api/auth/passkey/login/start", { method: "POST" })
      const startBody = (await startRes.json()) as {
        data?: { auth_session: string; authn_params_public_key: unknown }
        error?: string
      }
      if (!startRes.ok || !startBody.data) {
        throw new Error(startBody.error ?? `Could not start passkey sign-in (${startRes.status})`)
      }

      const credential = await startAuthentication({
        optionsJSON: startBody.data.authn_params_public_key as Parameters<
          typeof startAuthentication
        >[0]["optionsJSON"],
      })

      const completeRes = await fetch("/api/auth/passkey/login/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auth_session: startBody.data.auth_session,
          authn_response: credential,
          return_to: returnTo,
        }),
      })
      const completeBody = (await completeRes.json()) as { redirect_url?: string; error?: string }
      if (!completeRes.ok || !completeBody.redirect_url) {
        throw new Error(completeBody.error ?? `Passkey sign-in failed (${completeRes.status})`)
      }

      setStep("done")
      onBeforeRedirect?.()
      window.location.assign(completeBody.redirect_url)
    } catch (err) {
      setStep("idle")
      const isCancel =
        err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError")
      if (!isCancel) {
        toast.error(err instanceof Error ? err.message : "Could not sign in with passkey")
      }
    }
  }

  async function sendOtpCode() {
    if (!email.trim()) {
      toast.error("Please enter your email address")
      return
    }
    setStep("otp-starting")
    try {
      if (profile) await saveGuestProfile(profile).catch(() => {})
      const res = await fetch("/api/auth/otp/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), allow_signup: true }),
      })
      const body = (await res.json()) as { data?: { auth_session: string }; error?: string }
      if (!res.ok || !body.data) {
        throw new Error(body.error ?? `Could not send code (${res.status})`)
      }
      setOtpAuthSession(body.data.auth_session)
      setStep("otp-sent")
    } catch (err) {
      setStep("otp-email")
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
        body: JSON.stringify({
          auth_session: otpAuthSession,
          otp: otpCode,
          return_to: returnTo,
        }),
      })
      const body = (await res.json()) as { redirect_url?: string; error?: string }
      if (!res.ok || !body.redirect_url) {
        throw new Error(body.error ?? `Verification failed (${res.status})`)
      }
      setStep("done")
      onBeforeRedirect?.()
      window.location.assign(body.redirect_url)
    } catch (err) {
      setStep("otp-sent")
      toast.error(err instanceof Error ? err.message : "Could not verify code")
    }
  }

  async function startPasskeySignup() {
    if (!email.trim()) {
      toast.error("Please enter your email address")
      return
    }
    if (profile) await saveGuestProfile(profile).catch(() => {})
    setVerificationCodes({})
    void passkeySignup.start({ email: email.trim(), returnTo })
  }

  const passkeyBusy = passkeySignup.status === "starting" || passkeySignup.status === "verifying"

  if (step === "done" || passkeySignup.status === "done") {
    return (
      <Card className="p-6 mb-6 bg-primary/5 border-primary/20">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Signing you in…
        </div>
      </Card>
    )
  }

  return (
    <Card className={className}>
      <div className="mb-3">
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {passkeySignup.status === "awaiting-codes" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Enter the code{passkeySignup.verificationRequired.length > 1 ? "s" : ""} we sent to
            confirm your{" "}
            {passkeySignup.verificationRequired.map((id) => IDENTIFIER_LABEL[id]).join(" and ")}.
          </p>
          {passkeySignup.verificationRequired.map((id) => (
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
              type="button"
              size="sm"
              onClick={() => void passkeySignup.submitCodes(verificationCodes)}
              disabled={
                passkeyBusy ||
                passkeySignup.verificationRequired.some(
                  (id) => (verificationCodes[id] ?? "").length !== 6,
                )
              }
            >
              {passkeyBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & create passkey"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                passkeySignup.reset()
                setStep("idle")
              }}
              disabled={passkeyBusy}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : step === "otp-email" || step === "otp-starting" ? (
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={step === "otp-starting"}
          />
          <Button type="button" onClick={sendOtpCode} disabled={step === "otp-starting"}>
            {step === "otp-starting" ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Mail className="h-4 w-4 mr-2" />
            )}
            Send code
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep("idle")}
            disabled={step === "otp-starting"}
          >
            Cancel
          </Button>
        </div>
      ) : step === "otp-sent" || step === "otp-verifying" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Enter the 6-digit code we sent to{" "}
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
              type="button"
              size="sm"
              onClick={verifyOtpCode}
              disabled={otpCode.length !== 6 || step === "otp-verifying"}
            >
              {step === "otp-verifying" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Verify & continue"
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStep("idle")}
              disabled={step === "otp-verifying"}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : step === "passkey-signup-email" ? (
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={passkeyBusy}
          />
          <Button type="button" onClick={startPasskeySignup} disabled={passkeyBusy}>
            {passkeyBusy ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Fingerprint className="h-4 w-4 mr-2" />
            )}
            Create passkey
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep("idle")}
            disabled={passkeyBusy}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={signInWithPasskey}
            disabled={step === "passkey-login"}
          >
            {step === "passkey-login" ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Fingerprint className="h-4 w-4 mr-2" />
            )}
            Sign in with passkey
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setStep("otp-email")}>
            <Mail className="h-4 w-4 mr-2" />
            Continue with email code
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setStep("passkey-signup-email")}
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Sign up with passkey
          </Button>
          <Button asChild type="button" variant="ghost" size="sm">
            <a href={`/auth/login?returnTo=${encodeURIComponent(returnTo)}`} onClick={() => onBeforeRedirect?.()}>
              <LogIn className="h-4 w-4 mr-2" />
              Other sign-in options
            </a>
          </Button>
        </div>
      )}
    </Card>
  )
}

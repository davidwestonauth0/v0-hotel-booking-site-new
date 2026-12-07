"use client"

import { useRef, useState } from "react"
import { startRegistration } from "@simplewebauthn/browser"

export type PasskeySignupIdentifier = "email" | "phone"

export type PasskeySignupStatus = "idle" | "starting" | "awaiting-codes" | "verifying" | "done"

interface PendingSignup {
  authSession: string
  authnParamsPublicKey: unknown
  authnResponse?: unknown
  returnTo?: string
}

export function usePasskeySignup(callbacks: {
  onSuccess: (redirectUrl: string) => void | Promise<void>
  onError: (message: string, kind: "cancelled" | "error") => void
}) {
  const [status, setStatus] = useState<PasskeySignupStatus>("idle")
  const [verificationRequired, setVerificationRequired] = useState<PasskeySignupIdentifier[]>([])
  const pendingRef = useRef<PendingSignup | null>(null)

  function reset() {
    pendingRef.current = null
    setVerificationRequired([])
    setStatus("idle")
  }

  async function completeWith(
    pending: PendingSignup,
    codes?: Partial<Record<PasskeySignupIdentifier, string>>,
  ) {
    setStatus("verifying")
    try {
      let authnResponse = pending.authnResponse
      if (!authnResponse) {
        authnResponse = await startRegistration({
          optionsJSON: pending.authnParamsPublicKey as Parameters<
            typeof startRegistration
          >[0]["optionsJSON"],
        })
        pending.authnResponse = authnResponse
      }

      const res = await fetch("/api/auth/passkey/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auth_session: pending.authSession,
          authn_response: authnResponse,
          ...(pending.returnTo ? { return_to: pending.returnTo } : {}),
          ...(codes && Object.keys(codes).length > 0 ? { verification: codes } : {}),
        }),
      })

      const body = (await res.json()) as {
        redirect_url?: string
        error?: string
        auth_session?: string
        verification_required?: PasskeySignupIdentifier[]
      }

      if (!res.ok) {
        // Retryable: wrong verification code — keep the SAME authnResponse!
        if (res.status === 400 && body.auth_session && body.verification_required?.length) {
          pending.authSession = body.auth_session
          setVerificationRequired(body.verification_required)
          setStatus("awaiting-codes")
          callbacks.onError(body.error ?? "Incorrect verification code. Please try again.", "error")
          return
        }
        throw new Error(body.error ?? `Registration complete failed (${res.status})`)
      }

      if (!body.redirect_url) {
        throw new Error("Missing redirect_url from passkey completion")
      }

      setStatus("done")
      await callbacks.onSuccess(body.redirect_url)
    } catch (err) {
      const isCancel =
        err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError")
      if (isCancel) {
        reset()
        callbacks.onError("Passkey cancelled", "cancelled")
        return
      }
      reset()
      callbacks.onError(err instanceof Error ? err.message : "Could not create account", "error")
    }
  }

  async function start(options: { email: string; name?: string; returnTo?: string }) {
    setStatus("starting")
    setVerificationRequired([])
    pendingRef.current = null

    try {
      const res = await fetch("/api/auth/passkey/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: options.email, name: options.name }),
      })
      const body = (await res.json()) as {
        data?: {
          auth_session: string
          authn_params_public_key: unknown
          verification_required?: PasskeyVerificationIdentifier[]
        }
        error?: string
      }
      if (!res.ok || !body.data) {
        throw new Error(body.error ?? `Registration start failed (${res.status})`)
      }

      const pending: PendingSignup = {
        authSession: body.data.auth_session,
        authnParamsPublicKey: body.data.authn_params_public_key,
        returnTo: options.returnTo,
      }
      pendingRef.current = pending

      if (body.data.verification_required?.length) {
        setVerificationRequired(body.data.verification_required)
        setStatus("awaiting-codes")
        return
      }

      await completeWith(pending)
    } catch (err) {
      reset()
      callbacks.onError(err instanceof Error ? err.message : "Could not start passkey signup", "error")
    }
  }

  async function submitCodes(codes: Partial<Record<PasskeySignupIdentifier, string>>) {
    if (!pendingRef.current) return
    await completeWith(pendingRef.current, codes)
  }

  return { status, verificationRequired, start, submitCodes, reset }
}

type PasskeyVerificationIdentifier = PasskeySignupIdentifier

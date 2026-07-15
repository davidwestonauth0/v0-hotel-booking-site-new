"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { startRegistration } from "@simplewebauthn/browser"
import { Fingerprint } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

interface EnrollResponse {
  id: string
  type: string
  authn_params_public_key?: unknown
  auth_session?: string
  [key: string]: unknown
}

function extractWebAuthnOptions(data: EnrollResponse): unknown {
  // Auth0 has used both `authn_params_public_key` and `auth_params` over time.
  // Fall back to the whole response if neither key is present.
  if (data.authn_params_public_key) return data.authn_params_public_key
  const fallback = (data as Record<string, unknown>).auth_params
  return fallback ?? data
}

export function PasskeyEnrollmentButton() {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)

  async function enroll() {
    setIsPending(true)
    try {
      const startRes = await fetch("/api/account/authentication-methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "passkey" }),
      })
      const startBody = await startRes.json()
      if (!startRes.ok) {
        throw new Error(startBody.error || `Enrollment failed (${startRes.status})`)
      }
      const enrollment = startBody.data as EnrollResponse
      const optionsJSON = extractWebAuthnOptions(enrollment) as Parameters<typeof startRegistration>[0]["optionsJSON"]

      const credential = await startRegistration({ optionsJSON })

      // Auth0 passkey enrollment is two-phase:
      //   Start  → POST /authentication-methods with {type:"passkey"}
      //          ← {auth_session, authn_params_public_key}  (no id yet)
      //   Complete → POST /authentication-methods with {authn_response, auth_session}
      //           ← {id, type, ...}  (method created)
      if (!enrollment.auth_session) {
        throw new Error("Passkey enrollment failed: no auth_session in start response")
      }
      const verifyRes = enrollment.id
        ? await fetch(`/api/account/authentication-methods/${encodeURIComponent(enrollment.id)}/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ authn_response: credential, auth_session: enrollment.auth_session }),
          })
        : await fetch("/api/account/authentication-methods", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ authn_response: credential, auth_session: enrollment.auth_session }),
          })

      if (!verifyRes.ok && verifyRes.status !== 204) {
        const errBody = await verifyRes.json().catch(() => ({}))
        throw new Error(errBody.error || `Verification failed (${verifyRes.status})`)
      }

      toast.success("Passkey added")
      router.refresh()
    } catch (err) {
      const isCancel = err instanceof Error && (err.name === "NotAllowedError" || err.name === "AbortError")
      const message = isCancel
        ? "Passkey enrollment cancelled"
        : err instanceof Error
          ? `${err.name}: ${err.message}`
          : "Could not add passkey"
      toast.error(message)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={enroll} disabled={isPending}>
      {isPending ? <Spinner className="h-4 w-4 mr-2" /> : <Fingerprint className="h-4 w-4 mr-2" />}
      Add passkey
    </Button>
  )
}

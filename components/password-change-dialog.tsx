"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Lock } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import type { EnrollResponse, PasswordPolicy } from "@/lib/auth0-myaccount"

const CHARACTER_TYPE_LABELS: Record<string, string> = {
  uppercase: "uppercase letters",
  lowercase: "lowercase letters",
  number: "numbers",
  special: "special characters",
}

function describePolicy(policy: PasswordPolicy | undefined): string[] {
  if (!policy) return []
  const hints: string[] = []
  const c = policy.complexity
  if (c?.min_length) {
    hints.push(`At least ${c.min_length} characters`)
  }
  if (c?.character_types?.length) {
    const names = c.character_types.map((t) => CHARACTER_TYPE_LABELS[t] ?? t).join(", ")
    const prefix = c.character_type_rule === "three_of_four" ? "At least 3 of: " : "Must include: "
    hints.push(`${prefix}${names}`)
  }
  if (policy.history?.active && policy.history.size) {
    hints.push(`Cannot reuse your last ${policy.history.size} passwords`)
  }
  if (policy.dictionary?.active) {
    hints.push("Cannot be a common dictionary word")
  }
  return hints
}

export function PasswordChangeDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [enrollment, setEnrollment] = useState<EnrollResponse | null>(null)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [starting, setStarting] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function startFlow() {
    setError(null)
    setStarting(true)
    try {
      const res = await fetch("/api/account/authentication-methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "password" }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        data?: EnrollResponse
        error?: string
      }
      if (!res.ok || !body.data) {
        throw new Error(body.error || `Failed to start password change (${res.status})`)
      }
      setEnrollment(body.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start password change")
    } finally {
      setStarting(false)
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      setEnrollment(null)
      setNewPassword("")
      setConfirmPassword("")
      setError(null)
      void startFlow()
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!enrollment) return
    if (!newPassword) {
      setError("Enter a new password.")
      return
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setError(null)
    setVerifying(true)
    try {
      const res = await fetch(
        `/api/account/authentication-methods/${encodeURIComponent(enrollment.id)}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            auth_session: enrollment.auth_session,
            new_password: newPassword,
          }),
        },
      )
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(body.error || `Password update failed (${res.status})`)
      }
      toast.success("Password updated")
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password")
    } finally {
      setVerifying(false)
    }
  }

  const policyHints = describePolicy(enrollment?.policy)

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Lock className="h-4 w-4 mr-2" />
          Change password
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change your password</DialogTitle>
          <DialogDescription>
            Choose a new password for your account.
          </DialogDescription>
        </DialogHeader>

        {starting ? (
          <div className="flex items-center justify-center py-8">
            <Spinner className="h-6 w-6" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {policyHints.length > 0 && (
              <ul className="rounded-md bg-muted/50 border border-border p-3 text-xs text-muted-foreground space-y-1 list-disc list-inside">
                {policyHints.map((hint, idx) => (
                  <li key={idx}>{hint}</li>
                ))}
              </ul>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={verifying || !enrollment}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={verifying || !enrollment}
                required
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={verifying}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={verifying || !enrollment}>
                {verifying && <Spinner className="h-4 w-4 mr-2" />}
                Update password
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

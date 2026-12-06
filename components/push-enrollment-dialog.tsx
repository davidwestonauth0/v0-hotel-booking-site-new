"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { BellRing } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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
import type { EnrollResponse } from "@/lib/auth0-myaccount"

const POLL_INTERVAL_MS = 3000
const STORAGE_KEY = "hotelzero_push_enrollment"

function readStoredEnrollment(): EnrollResponse | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as EnrollResponse) : null
  } catch {
    return null
  }
}

function writeStoredEnrollment(enrollment: EnrollResponse | null) {
  if (typeof window === "undefined") return
  try {
    if (enrollment) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(enrollment))
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

export function PushEnrollmentDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [enrollment, setEnrollment] = useState<EnrollResponse | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [polling, setPolling] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function stopPolling() {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setPolling(false)
  }

  async function startEnrollment() {
    setError(null)
    setStarting(true)
    try {
      const res = await fetch("/api/account/authentication-methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "push-notification" }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        data?: EnrollResponse
        error?: string
      }
      if (!res.ok || !body.data) {
        throw new Error(body.error || `Failed to start push enrollment (${res.status})`)
      }
      setEnrollment(body.data)
      writeStoredEnrollment(body.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start push enrollment")
    } finally {
      setStarting(false)
    }
  }

  useEffect(() => {
    if (!open || !enrollment?.id || !enrollment.auth_session) {
      stopPolling()
      return
    }

    setPolling(true)
    let cancelled = false

    async function checkStatus() {
      if (cancelled || !enrollment) return
      try {
        const res = await fetch(
          `/api/account/authentication-methods/${encodeURIComponent(enrollment.id)}/verify`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ auth_session: enrollment.auth_session }),
          },
        )
        const body = (await res.json().catch(() => ({}))) as {
          data?: { confirmed?: boolean }
          error?: string
        }
        if (res.ok && body.data?.confirmed !== false) {
          stopPolling()
          writeStoredEnrollment(null)
          toast.success("Push notification device enrolled")
          setOpen(false)
          router.refresh()
        }
      } catch {
        // Keep polling on transient errors
      }
    }

    timerRef.current = setInterval(() => {
      void checkStatus()
    }, POLL_INTERVAL_MS)

    return () => {
      cancelled = true
      stopPolling()
    }
  }, [open, enrollment, router])

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      const existing = readStoredEnrollment()
      if (existing) {
        setEnrollment(existing)
      } else {
        void startEnrollment()
      }
    } else {
      stopPolling()
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <BellRing className="h-4 w-4 mr-2" />
          Add push notification
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Set up push notifications</DialogTitle>
          <DialogDescription>
            Scan this QR code with the Auth0 Guardian app on your phone.
          </DialogDescription>
        </DialogHeader>

        {starting ? (
          <div className="flex items-center justify-center py-8">
            <Spinner className="h-6 w-6" />
          </div>
        ) : error ? (
          <p className="text-sm text-destructive py-4">{error}</p>
        ) : enrollment?.barcode_uri ? (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="rounded-lg bg-white p-4 border border-border">
              <QRCodeSVG value={enrollment.barcode_uri} size={192} />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {polling && <Spinner className="h-3.5 w-3.5" />}
              <span>Waiting for confirmation in Auth0 Guardian…</span>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              writeStoredEnrollment(null)
              setEnrollment(null)
              setOpen(false)
            }}
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

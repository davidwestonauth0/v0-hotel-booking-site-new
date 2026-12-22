"use client"

import { ShieldAlert, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"

interface ImpersonationBannerProps {
  targetName: string
  actorEmail?: string
}

export function ImpersonationBanner({
  targetName,
  actorEmail,
}: ImpersonationBannerProps) {
  return (
    <div
      role="status"
      className="sticky top-0 z-50 w-full border-b border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
    >
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong className="font-semibold">Impersonation active:</strong>{" "}
            Viewing as <strong className="font-semibold">{targetName}</strong>
            {actorEmail ? (
              <span className="text-amber-800 dark:text-amber-200">
                {" "}
                (acting as {actorEmail})
              </span>
            ) : null}
          </span>
        </div>

        {/* Plain <a> — /auth/logout is handled by Auth0 middleware and returns a redirect */}
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-7 border-amber-400 bg-amber-100/80 text-amber-950 hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100 dark:hover:bg-amber-900"
        >
          <a href="/auth/logout" className="gap-1.5">
            <LogOut className="h-3.5 w-3.5" />
            End impersonation
          </a>
        </Button>
      </div>
    </div>
  )
}

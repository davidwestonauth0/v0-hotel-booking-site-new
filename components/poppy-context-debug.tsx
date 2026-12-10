"use client"

import { useEffect, useState } from "react"
import { poppy } from "@auth0/nextjs-auth0"

// Shows who's actually driving the current browser session once Poppy
// (Personal Agent Protocol) is enabled on the tenant — a guest agent join, a
// signed-in agent acting on the account holder's behalf, or nothing (a
// regular human visitor). Calls the browser poppy singleton's
// getContext(), which 404s as poppy_not_enabled until the lib/auth0.ts
// `poppy` option is turned on — that's expected pre-launch, not an error, so
// it's swallowed rather than surfaced.
//
// Hidden entirely unless NEXT_PUBLIC_SHOW_DEBUG_WIDGETS is unset or "true",
// same as the other debug widgets in app/layout.tsx.
const SHOW_DEBUG_WIDGETS = process.env.NEXT_PUBLIC_SHOW_DEBUG_WIDGETS !== "false"

type PoppyContextState =
  | { kind: "human" }
  | { kind: "agent"; state: "guest" | "signed_in"; actSub: string }
  | null

export function PoppyContextDebug() {
  const [context, setContext] = useState<PoppyContextState>(null)

  useEffect(() => {
    if (!SHOW_DEBUG_WIDGETS) return
    let cancelled = false
    void poppy
      .getContext()
      .then((result) => {
        if (cancelled) return
        if (result.kind === "agent") {
          setContext({ kind: "agent", state: result.state, actSub: result.act.sub })
        } else {
          setContext({ kind: "human" })
        }
      })
      .catch(() => {
        // poppy_not_enabled (option off) or poppy_context_unavailable — both
        // are expected states for this widget, not failures to report.
        if (!cancelled) setContext(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!SHOW_DEBUG_WIDGETS || !context || context.kind !== "agent") return null

  return (
    <div className="fixed bottom-6 right-[30rem] z-50 font-mono text-xs">
      <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950 shadow-lg">
        <div className="font-semibold">
          {context.state === "guest" ? "Guest agent session" : "Signed in via agent"}
        </div>
        <div className="mt-0.5 max-w-xs truncate text-amber-800">{context.actSub}</div>
      </div>
    </div>
  )
}

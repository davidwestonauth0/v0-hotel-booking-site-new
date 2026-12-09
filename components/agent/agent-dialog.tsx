"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Bot, X } from "lucide-react"
import { AgentChat } from "@/components/agent/agent-chat"

export function AgentDialog() {
  const [open, setOpen] = useState(false)

  // A guest's sign-in redirect (passkey / OTP / plain Auth0 login — see
  // GuestLoginPrompt) lands back with ?agent_login=1. AgentChat restores the
  // transcript from sessionStorage, so reopening the dialog here is what lets
  // the guest see the restore and auto-continue happen.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.has("agent_login")) return
    setOpen(true)
    params.delete("agent_login")
    const query = params.toString()
    window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : ""))
  }, [])

  return (
    <>
      <Button
        onClick={() => setOpen((o) => !o)}
        size="icon"
        className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full shadow-lg"
        aria-label="Open booking assistant"
      >
        {open ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
      </Button>

      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[min(24rem,calc(100vw-3rem))] h-[min(32rem,calc(100vh-8rem))] bg-card border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="border-b px-4 py-3 flex items-center gap-2 flex-shrink-0">
            <Bot className="h-5 w-5 text-primary" />
            <span className="font-semibold">Booking Assistant</span>
          </div>
          <AgentChat />
        </div>
      )}
    </>
  )
}

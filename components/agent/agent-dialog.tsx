"use client"

import { useState } from "react"
import { useSessionUser as useUser } from "@/components/session-user-provider"
import { Button } from "@/components/ui/button"
import { Bot, X } from "lucide-react"
import { AgentChat } from "@/components/agent/agent-chat"

export function AgentDialog() {
  const [open, setOpen] = useState(false)
  const { user, isLoading } = useUser()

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

          {isLoading ? null : user ? (
            <AgentChat />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm text-muted-foreground">Sign in to chat with the booking assistant.</p>
              <a href="/auth/login?returnTo=/">
                <Button size="sm">Sign In</Button>
              </a>
            </div>
          )}
        </div>
      )}
    </>
  )
}

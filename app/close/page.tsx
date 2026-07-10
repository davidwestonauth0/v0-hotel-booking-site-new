"use client"

import { useEffect } from "react"

export default function ClosePage() {
  useEffect(() => {
    window.close()
  }, [])

  return <p className="p-6 text-sm text-muted-foreground">You can close this window.</p>
}

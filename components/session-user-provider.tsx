"use client"

import type React from "react"
import { createContext, useContext } from "react"

export interface SessionUser {
  sub?: string
  name?: string
  email?: string
  picture?: string
  org_id?: string
  [key: string]: unknown
}

interface SessionUserContextValue {
  user: SessionUser | null
  isLoading: boolean
  isPoppyAgent: boolean
}

const SessionUserContext = createContext<SessionUserContextValue>({
  user: null,
  isLoading: false,
  isPoppyAgent: false,
})

export function SessionUserProvider({
  user,
  isPoppyAgent = false,
  children,
}: {
  user: SessionUser | null
  isPoppyAgent?: boolean
  children: React.ReactNode
}) {
  return (
    <SessionUserContext.Provider value={{ user, isLoading: false, isPoppyAgent }}>
      {children}
    </SessionUserContext.Provider>
  )
}

export function useSessionUser(): SessionUserContextValue {
  return useContext(SessionUserContext)
}

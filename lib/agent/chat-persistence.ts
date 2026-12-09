import type { UIMessage } from "ai"

// Every guest sign-in option (passkey login/signup, email OTP, plain Auth0
// redirect) ends in a full top-level navigation to establish the session
// cookie. useChat state is in-memory only, so without this the transcript is
// gone when the guest lands back. Single-use: written right before a
// redirect, consumed and cleared on the next mount — a resume mechanism, not
// a durable chat history.
const STORAGE_KEY = "hotelzero_agent_chat"

interface PersistedAgentChat {
  id: string
  messages: UIMessage[]
}

export function persistAgentChatBeforeRedirect(id: string, messages: UIMessage[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ id, messages }))
  } catch {
    // Storage unavailable/full — resume just won't work; not worth failing the sign-in over.
  }
}

export function consumePersistedAgentChat(): PersistedAgentChat | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    sessionStorage.removeItem(STORAGE_KEY)
    const parsed = JSON.parse(raw) as PersistedAgentChat
    if (!parsed.id || !Array.isArray(parsed.messages)) return null
    return parsed
  } catch {
    return null
  }
}

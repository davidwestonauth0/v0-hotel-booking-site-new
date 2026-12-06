// Browser-side anonymous session helpers — SDK migration version.
//
// @auth0/nextjs-auth0 >= 4.33.0 natively manages anonymous session cookies and
// auto-mints/attaches anon_transfer_token on every startInteractiveLogin call
// (lib/auth0.ts: anonymousSession.enabled). This file calls our own
// /api/anon-session server route, which handles Auth0 API calls server-side
// and writes the SDK-compatible httpOnly encrypted cookie on our domain.
//
// endAnonymousSession() calls the SDK's built-in /auth/anonymous-session/logout route.

const ANON_SESSION_METADATA_STORAGE_KEY = "auth0_anon_session_metadata"
const ANON_SESSION_CHANGE_EVENT = "hotelzero:anon-session-change"

// Legacy keys cleaned up on logout/migration from the old localStorage implementation.
const LEGACY_ANON_SESSION_STORAGE_KEY = "auth0_anon_session_token"
const LEGACY_ANON_ACCESS_TOKEN_STORAGE_KEY = "auth0_anon_access_token"

function notifyAnonymousSessionChange(): void {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(ANON_SESSION_CHANGE_EVENT))
}

export function onAnonymousSessionChange(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(ANON_SESSION_CHANGE_EVENT, callback)
  return () => window.removeEventListener(ANON_SESSION_CHANGE_EVENT, callback)
}

// ── Local metadata cache (for dedup + debug display) ─────────────────────

export function getStoredAnonymousSessionMetadata(): Record<string, string> | null {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(ANON_SESSION_METADATA_STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Record<string, string>
  } catch {
    return null
  }
}

function setStoredAnonymousSessionMetadata(metadata: Record<string, string>): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(ANON_SESSION_METADATA_STORAGE_KEY, JSON.stringify(metadata))
}

export function clearAnonymousSessionToken(): void {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(ANON_SESSION_METADATA_STORAGE_KEY)
  window.localStorage.removeItem(LEGACY_ANON_SESSION_STORAGE_KEY)
  window.localStorage.removeItem(LEGACY_ANON_ACCESS_TOKEN_STORAGE_KEY)
}

// ── Session sync ──────────────────────────────────────────────────────────

let pendingSync: Promise<void> = Promise.resolve()

async function doSyncMergedMetadata(patch: Record<string, string>): Promise<void> {
  if (typeof window === "undefined") return
  const existing = getStoredAnonymousSessionMetadata() ?? {}
  const merged = { ...existing, ...patch }
  try {
    const res = await fetch("/api/anon-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: merged }),
    })
    if (res.ok) {
      const data = (await res.json()) as { metadata?: Record<string, string> | null }
      if (data.metadata) {
        setStoredAnonymousSessionMetadata(data.metadata)
      } else if (Object.keys(merged).length > 0) {
        setStoredAnonymousSessionMetadata(merged)
      }
      notifyAnonymousSessionChange()
    }
  } catch {
    // Best-effort — personalization metadata, not required for booking to work.
  }
}

export function syncMergedMetadata(patch: Record<string, string>): Promise<void> {
  pendingSync = pendingSync.then(() => doSyncMergedMetadata(patch))
  return pendingSync
}

// Preserved for existing callers (AnonymousSessionInit and RoomSelection).
// Calling with no args establishes the auth0_anon cookie on first visit;
// calling with metadata merges & updates the existing session server-side.
export function syncAnonymousSession(metadata?: Record<string, string>): Promise<void> {
  return syncMergedMetadata(metadata ?? {})
}

// ── Session cleanup ───────────────────────────────────────────────────────

export async function endAnonymousSession(): Promise<void> {
  if (typeof window === "undefined") return
  try {
    await fetch("/auth/anonymous-session/logout", { method: "POST" })
  } catch {
    // Best-effort.
  } finally {
    clearAnonymousSessionToken()
    notifyAnonymousSessionChange()
  }
}

// ── Transfer token & legacy stubs ─────────────────────────────────────────

// No-op: the SDK auto-mints and attaches anon_transfer_token server-side
// inside startInteractiveLogin whenever anonymousSession.enabled is true.
export async function withAnonTransferToken(url: string): Promise<string> {
  return url
}

// Stubs — the tokens now live in the httpOnly auth0_anon cookie server-side.
export function getStoredAnonymousSessionToken(): string | null {
  return null
}

export function getStoredAnonymousAccessToken(): string | null {
  return null
}

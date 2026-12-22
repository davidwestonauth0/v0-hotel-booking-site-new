"use client"

const ANON_SESSION_METADATA_STORAGE_KEY = "auth0_anon_session_metadata"
const ANON_SESSION_CHANGE_EVENT = "hotelzero:anon-session-change"
const MAX_CITIES = 10

function isOnCheckoutPage(): boolean {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/checkout")
}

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

// ── Session sync ──────────────────────────────────────────────────────────

export function syncMergedMetadata(patch: Record<string, string>): void {
  if (isOnCheckoutPage()) return
  void (async () => {
    const existing = getStoredAnonymousSessionMetadata() ?? {}
    const merged = { ...existing, ...patch }
    try {
      const res = await fetch("/api/anon-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metadata: merged }),
      })
      if (res.ok) {
        const data = (await res.json()) as { metadata?: Record<string, string> }
        setStoredAnonymousSessionMetadata(data.metadata ?? merged)
        notifyAnonymousSessionChange()
      }
    } catch {
      // Best-effort — personalization metadata, not required for browsing.
    }
  })()
}

export function syncAnonymousSession(metadata?: Record<string, string>): void {
  if (isOnCheckoutPage()) return
  if (metadata) {
    syncMergedMetadata(metadata)
    return
  }
  void (async () => {
    try {
      const res = await fetch("/api/anon-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      if (res.ok) {
        const data = (await res.json()) as { metadata?: Record<string, string> | null }
        if (data.metadata) setStoredAnonymousSessionMetadata(data.metadata)
        notifyAnonymousSessionChange()
      }
    } catch {
      // Best-effort.
    }
  })()
}

export async function endAnonymousSession(): Promise<void> {
  if (typeof window === "undefined") return
  if (isOnCheckoutPage()) return
  if (!window.localStorage.getItem(ANON_SESSION_METADATA_STORAGE_KEY)) return
  try {
    await fetch("/api/anon-session", { method: "DELETE" })
    window.localStorage.removeItem(ANON_SESSION_METADATA_STORAGE_KEY)
    notifyAnonymousSessionChange()
  } catch {
    // Best-effort.
  }
}

// ── City browsing capture ─────────────────────────────────────────────────

function normalizeCity(raw: string): string {
  // Turns "London, UK" or " edinburgh , Scotland " into "London" / "Edinburgh"
  const primary = raw.split(",")[0]?.trim() ?? ""
  if (!primary) return ""
  return primary
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}

function parseCities(raw: string | undefined): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      : []
  } catch {
    return []
  }
}

export function getStoredBrowsingCities(): string[] {
  return parseCities(getStoredAnonymousSessionMetadata()?.cities)
}

/**
 * Records a city the guest is browsing. Updates `current_city` and appends
 * to the distinct `cities` list (capped at 10, oldest dropped). Skips the
 * network call if `current_city` is already set to this city and it's
 * already in `cities`.
 */
export function recordBrowsingCity(rawCity: string): void {
  const city = normalizeCity(rawCity)
  if (!city) return

  const cached = getStoredAnonymousSessionMetadata()
  const existingCities = parseCities(cached?.cities)
  const alreadyCurrent = cached?.current_city?.toLowerCase() === city.toLowerCase()
  const alreadyInList = existingCities.some((c) => c.toLowerCase() === city.toLowerCase())

  if (alreadyCurrent && alreadyInList) return

  const deduped = existingCities.filter((c) => c.toLowerCase() !== city.toLowerCase())
  const updated = [...deduped, city].slice(-MAX_CITIES)

  syncMergedMetadata({
    current_city: city,
    cities: JSON.stringify(updated),
  })
}

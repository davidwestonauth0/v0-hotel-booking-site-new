import "server-only"

// A tiny in-memory ring buffer that mirrors what the OBO/token-exchange call
// site (lib/mcp/bookings-client.ts) already does at the moment an exchange
// happens — surfaced to the debug widget instead of requiring tenant log
// access. Resets on restart/redeploy; that's fine, it's a debug-only
// "recent activity" feed, not an audit trail.
//
// Deliberately read-only from the widget's point of view: nothing here
// triggers a fresh exchange. The MCP→Bookings exchange only happens as a
// side effect of its real caller (an agent tool call) — this just records
// whatever already happened.
export interface TokenExchangeLogEntry {
  id: string
  label: string
  at: number
  audience?: string
  scope?: string
  subjectSub?: string
  // Omitted for exchanges whose output is a single-use/short-lived
  // credential rather than a normal scoped API access token.
  accessToken?: string
  meta?: Record<string, string | number | boolean | undefined>
}

const MAX_ENTRIES = 15

let entries: TokenExchangeLogEntry[] = []

export function recordTokenExchange(entry: Omit<TokenExchangeLogEntry, "id" | "at">): void {
  entries = [{ ...entry, id: crypto.randomUUID(), at: Date.now() }, ...entries].slice(0, MAX_ENTRIES)
}

export function getRecentTokenExchanges(): TokenExchangeLogEntry[] {
  return entries
}

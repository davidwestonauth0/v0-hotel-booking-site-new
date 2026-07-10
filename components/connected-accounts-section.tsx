"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Link2, Unlink, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { ConnectedAccountsConnection, ConnectedAccount } from "@/lib/auth0-myaccount"

// Maps Auth0 strategy names to friendly display labels.
const STRATEGY_LABELS: Record<string, string> = {
  "google-oauth2": "Google",
  github: "GitHub",
  twitter: "Twitter / X",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  microsoft: "Microsoft",
  apple: "Apple",
  dropbox: "Dropbox",
  salesforce: "Salesforce",
  slack: "Slack",
  spotify: "Spotify",
  box: "Box",
  instagram: "Instagram",
}

function friendlyName(connection: ConnectedAccountsConnection): string {
  return (
    STRATEGY_LABELS[connection.strategy] ??
    STRATEGY_LABELS[connection.name] ??
    connection.name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  )
}

interface ConnectedAccountsSectionProps {
  connections: ConnectedAccountsConnection[]
  accounts: ConnectedAccount[]
  error?: string | null
}

export function ConnectedAccountsSection({ connections, accounts: initialAccounts, error }: ConnectedAccountsSectionProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [accounts, setAccounts] = useState<ConnectedAccount[]>(initialAccounts)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)

  // Surface an error and clean up query params after an OAuth redirect.
  useEffect(() => {
    const caError = searchParams.get("ca_error")
    if (!caError) return
    setConnectError(caError)
    const url = new URL(window.location.href)
    url.searchParams.delete("ca_connected")
    url.searchParams.delete("ca_error")
    window.history.replaceState(null, "", url.toString())
  }, [searchParams])

  async function handleDisconnect(accountId: string, label: string) {
    if (!window.confirm(`Disconnect ${label}? This removes the stored tokens from Auth0's Token Vault.`)) return
    setDisconnecting(accountId)
    try {
      const res = await fetch(`/api/account/connected-accounts/${encodeURIComponent(accountId)}`, {
        method: "DELETE",
      })
      if (!res.ok && res.status !== 204) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `Failed to disconnect (${res.status})`)
      }
      setAccounts((prev) => prev.filter((a) => a.id !== accountId))
      router.refresh()
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Could not disconnect account")
    } finally {
      setDisconnecting(null)
    }
  }

  const accountsByConnection = new Map<string, ConnectedAccount[]>()
  for (const account of accounts) {
    const list = accountsByConnection.get(account.connection) ?? []
    list.push(account)
    accountsByConnection.set(account.connection, list)
  }

  return (
    <section>
      <div className="flex items-center gap-2 mb-4">
        <Link2 className="h-5 w-5 text-muted-foreground" />
        <h2 className="text-xl font-bold text-foreground">Connected Accounts</h2>
      </div>

      {connectError && <p className="text-sm text-destructive mb-3">{connectError}</p>}

      {error ? (
        <Card className="p-6">
          <p className="text-sm text-muted-foreground">We couldn&apos;t load your connected accounts.</p>
          <p className="mt-2 text-xs text-muted-foreground font-mono break-words">{error}</p>
        </Card>
      ) : connections.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-muted-foreground">No external connections are configured on this tenant.</p>
        </Card>
      ) : (
        <Card className="p-0 gap-0 divide-y">
          {connections.map((conn) => {
            const label = friendlyName(conn)
            const connected = accountsByConnection.get(conn.name) ?? []

            return (
              <div key={conn.name} className="flex items-start justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{label}</p>
                  {connected.length > 0 ? (
                    <div className="mt-1 space-y-1">
                      {connected.map((account) => (
                        <div key={account.id} className="flex items-center gap-2">
                          <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                            Connected
                          </span>
                          {account.created_at && (
                            <span className="text-xs text-muted-foreground">
                              since{" "}
                              {new Date(account.created_at).toLocaleDateString("en-GB", {
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                              })}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground mt-0.5">Not connected</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {connected.length === 0 ? (
                    <Button variant="outline" size="sm" asChild>
                      <a href={`/auth/connect?connection=${encodeURIComponent(conn.name)}&returnTo=${encodeURIComponent("/profile")}`}>
                        <Link2 className="h-4 w-4 mr-2" />
                        Connect
                      </a>
                    </Button>
                  ) : (
                    connected.map((account) => {
                      const isPending = disconnecting === account.id
                      return (
                        <Button
                          key={account.id}
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          aria-label={`Disconnect ${label}`}
                          onClick={() => handleDisconnect(account.id, label)}
                        >
                          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlink className="h-4 w-4" />}
                        </Button>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })}
        </Card>
      )}
    </section>
  )
}

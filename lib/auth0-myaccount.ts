import "server-only"
import { auth0, getDomain } from "@/lib/auth0"

export class MyAccountApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "MyAccountApiError"
  }
}

// Connected-accounts scopes for the My Account API. Kept separate from any
// other My Account scopes so we only ever request what this feature needs.
const CA_SCOPES = [
  "read:me:connected_accounts",
  "create:me:connected_accounts",
  "delete:me:connected_accounts",
].join(" ")

// The My Account API is registered against the tenant's canonical domain
// (e.g. https://your-tenant.eu.auth0.com/me/) even when the app uses a custom
// domain for sign-in. Honour an explicit override; otherwise fall back to the
// issuer domain.
function getAudience(): string {
  const override = process.env.AUTH0_MY_ACCOUNT_AUDIENCE
  if (override) return override
  const domain = getDomain()
  if (!domain) throw new MyAccountApiError("Auth0 domain is not configured")
  return `https://${domain}/me/`
}

function getBaseUrl(): string {
  const override = process.env.AUTH0_MY_ACCOUNT_BASE_URL
  if (override) return override.replace(/\/$/, "")
  try {
    const aud = new URL(getAudience())
    return `${aud.origin}/me/v1`
  } catch {
    const domain = getDomain()
    return `https://${domain}/me/v1`
  }
}

// Relies on Multi-Resource Refresh Tokens being enabled for this Auth0
// application, so the same refresh token can mint an access token for the
// My Account API audience in addition to the app's login audience.
async function getMyAccountToken(): Promise<string> {
  if (!auth0) throw new MyAccountApiError("Auth0 is not configured")
  try {
    const result = await auth0.getAccessToken({
      audience: getAudience(),
      scope: CA_SCOPES,
      refresh: true,
    })
    return result.token
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    throw new MyAccountApiError(
      `Could not obtain My Account API token (${message}). Check that the My Account API is activated and Multi-Resource Refresh Tokens are configured for this application.`,
    )
  }
}

async function callMyAccountApi(
  path: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<Response> {
  const accessToken = await getMyAccountToken()
  const headers = new Headers(init?.headers)
  headers.set("Authorization", `Bearer ${accessToken}`)
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }

  return fetch(`${getBaseUrl()}${path}`, {
    method: init?.method ?? "GET",
    headers,
    body: init?.body,
  })
}

async function readErrorBody(res: Response): Promise<{ detail?: string }> {
  try {
    return (await res.clone().json()) as { detail?: string }
  } catch {
    return {}
  }
}

export interface InitiateConnectResponse {
  auth_session: string
  connect_uri: string
  expires_in: number
}

export interface CompleteConnectResponse {
  id: string
  connection: string
  created_at: string
  scopes: string[]
  access_type: string
}

export interface ConnectedAccountsConnection {
  name: string
  strategy: string
  scopes: string[]
}

export interface ConnectedAccount {
  id: string
  connection: string
  access_type: string
  scopes: string[]
  created_at: string
}

export async function listConnections(): Promise<ConnectedAccountsConnection[]> {
  const res = await callMyAccountApi("/connected-accounts/connections")
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to list connections: ${errBody.detail ?? res.statusText}`, res.status)
  }
  const data = (await res.json()) as { connections?: ConnectedAccountsConnection[] }
  return data.connections ?? []
}

export async function listConnectedAccounts(connection?: string): Promise<ConnectedAccount[]> {
  const path = connection
    ? `/connected-accounts/accounts?connection=${encodeURIComponent(connection)}`
    : "/connected-accounts/accounts"
  const res = await callMyAccountApi(path)
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to list connected accounts: ${errBody.detail ?? res.statusText}`, res.status)
  }
  const data = (await res.json()) as { accounts?: ConnectedAccount[] }
  return data.accounts ?? []
}

export async function deleteConnectedAccount(id: string): Promise<void> {
  const res = await callMyAccountApi(`/connected-accounts/accounts/${encodeURIComponent(id)}`, { method: "DELETE" })
  if (!res.ok && res.status !== 204) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to disconnect account: ${errBody.detail ?? res.statusText}`, res.status)
  }
}

export async function initiateConnectedAccount(options: {
  connection: string
  redirectUri: string
  state: string
  scopes?: string[]
}): Promise<InitiateConnectResponse> {
  const body: Record<string, unknown> = {
    connection: options.connection,
    redirect_uri: options.redirectUri,
    state: options.state,
  }
  if (options.scopes?.length) body.scopes = options.scopes

  const res = await callMyAccountApi("/connected-accounts/connect", {
    method: "POST",
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to initiate connected account: ${errBody.detail ?? res.statusText}`,
      res.status,
    )
  }
  return res.json() as Promise<InitiateConnectResponse>
}

export async function completeConnectedAccount(options: {
  authSession: string
  connectCode: string
  redirectUri: string
}): Promise<CompleteConnectResponse> {
  const res = await callMyAccountApi("/connected-accounts/complete", {
    method: "POST",
    body: JSON.stringify({
      auth_session: options.authSession,
      connect_code: options.connectCode,
      redirect_uri: options.redirectUri,
    }),
  })
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to complete connected account: ${errBody.detail ?? res.statusText}`,
      res.status,
    )
  }
  return res.json() as Promise<CompleteConnectResponse>
}

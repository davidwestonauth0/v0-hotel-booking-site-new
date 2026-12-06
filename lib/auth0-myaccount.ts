import "server-only"
import { auth0, getDomain } from "@/lib/auth0"

export class MyAccountApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "MyAccountApiError"
  }
}

// Keep these two scope sets separate: the CA scopes are only requested when
// actually calling connected-accounts endpoints. Mixing them into every My
// Account API call would break passkey / TOTP enrollment for users whose
// refresh tokens were issued before CA scopes were consented.
const AUTH_METHODS_SCOPES = [
  "read:me:authentication_methods",
  "create:me:authentication_methods",
  "update:me:authentication_methods",
  "delete:me:authentication_methods",
].join(" ")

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
// Exported (also) for /api/debug/authenticated-session's MRRT row.
export function getAudience(): string {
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
// Exported (also) for /api/debug/authenticated-session — this IS the MRRT
// cross-audience exchange (refresh: true forces it every call rather than
// reusing a cached same-audience token), so it's the real thing to show in
// the debug widget, not a simulation of it.
export async function getMyAccountToken(scope: string = AUTH_METHODS_SCOPES): Promise<string> {
  if (!auth0) throw new MyAccountApiError("Auth0 is not configured")
  try {
    const result = await auth0.getAccessToken({
      audience: getAudience(),
      scope,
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
  scope?: string,
): Promise<Response> {
  const accessToken = await getMyAccountToken(scope)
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

// Auth0 returns this when a social-only user has no enrolled factors and no
// linked database identity. Treat as an empty list rather than an error.
const NO_AUTHENTICATORS_ERROR = "https://auth0.com/api-errors/A0E-400-0001"

async function readErrorBody(res: Response): Promise<{ type?: string; title?: string; detail?: string }> {
  try {
    return (await res.clone().json()) as { type?: string; title?: string; detail?: string }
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
  const res = await callMyAccountApi("/connected-accounts/connections", undefined, CA_SCOPES)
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
  const res = await callMyAccountApi(path, undefined, CA_SCOPES)
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to list connected accounts: ${errBody.detail ?? res.statusText}`, res.status)
  }
  const data = (await res.json()) as { accounts?: ConnectedAccount[] }
  return data.accounts ?? []
}

export async function deleteConnectedAccount(id: string): Promise<void> {
  const res = await callMyAccountApi(
    `/connected-accounts/accounts/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    CA_SCOPES,
  )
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

  const res = await callMyAccountApi(
    "/connected-accounts/connect",
    { method: "POST", body: JSON.stringify(body) },
    CA_SCOPES,
  )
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
  const res = await callMyAccountApi(
    "/connected-accounts/complete",
    {
      method: "POST",
      body: JSON.stringify({
        auth_session: options.authSession,
        connect_code: options.connectCode,
        redirect_uri: options.redirectUri,
      }),
    },
    CA_SCOPES,
  )
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to complete connected account: ${errBody.detail ?? res.statusText}`,
      res.status,
    )
  }
  return res.json() as Promise<CompleteConnectResponse>
}

// ── Authentication Methods (2FA / passkeys) ─────────────────────────────────

export interface AuthenticationMethod {
  id: string
  type: string
  confirmed?: boolean
  created_at?: string
  last_auth_at?: string
  name?: string
  email?: string
  phone_number?: string
  preferred_authentication_method?: string
  authentication_methods?: Array<{ id: string; type: string }>
  [key: string]: unknown
}

export type EnrollmentType = "totp" | "passkey" | "phone"

export interface EnrollResponse {
  id: string
  type: string
  // TOTP-specific
  barcode_uri?: string
  secret?: string
  // Passkey-specific (WebAuthn registration options)
  authn_params_public_key?: unknown
  // Some Auth0 tenants nest WebAuthn options under a different key
  auth_session?: string
  [key: string]: unknown
}

export type VerifyBody = { auth_session?: string; otp_code: string } | { auth_session?: string; authn_response: unknown }

export async function listAuthenticationMethods(): Promise<AuthenticationMethod[]> {
  const res = await callMyAccountApi("/authentication-methods")
  if (!res.ok) {
    if (res.status === 400) {
      const body = await readErrorBody(res)
      if (body.type === NO_AUTHENTICATORS_ERROR) return []
    }
    throw new MyAccountApiError(`Failed to list authentication methods: ${res.status} ${res.statusText}`, res.status)
  }
  const data = (await res.json()) as AuthenticationMethod[] | { authentication_methods?: AuthenticationMethod[] }
  return Array.isArray(data) ? data : data.authentication_methods ?? []
}

export async function deleteAuthenticationMethod(id: string): Promise<void> {
  const res = await callMyAccountApi(`/authentication-methods/${encodeURIComponent(id)}`, { method: "DELETE" })
  if (!res.ok && res.status !== 204) {
    throw new MyAccountApiError(`Failed to delete authentication method: ${res.status} ${res.statusText}`, res.status)
  }
}

export async function enrollAuthenticationMethod(input: {
  type: EnrollmentType
  name?: string
  phone_number?: string
  preferred_authentication_method?: "sms" | "voice"
}): Promise<EnrollResponse> {
  const res = await callMyAccountApi("/authentication-methods", { method: "POST", body: JSON.stringify(input) })
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to enroll authentication method: ${body.detail || res.statusText}`, res.status)
  }
  return (await res.json()) as EnrollResponse
}

// Strip only the non-standard @simplewebauthn fields from the response
// sub-object — publicKey, publicKeyAlgorithm, authenticatorData are added by
// @simplewebauthn client-side for convenience but aren't part of the
// standard AuthenticatorAttestationResponseJSON spec.
function normalizeWebAuthnResponse(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw
  const cred = raw as Record<string, unknown>
  const resp = cred.response as Record<string, unknown> | undefined
  if (!resp || typeof resp !== "object") return raw
  const { publicKey: _pk, publicKeyAlgorithm: _alg, authenticatorData: _ad, ...standardResp } = resp
  return { ...cred, response: standardResp }
}

// Passkey enrollment is a two-step flow: the start call returns
// auth_session + WebAuthn options (no ID). Completion POSTs the credential
// back to the same endpoint and Auth0 creates the auth method atomically.
export async function completePasskeyEnrollment(options: {
  authSession: string
  authnResponse: unknown
}): Promise<EnrollResponse> {
  const res = await callMyAccountApi("/authentication-methods", {
    method: "POST",
    body: JSON.stringify({
      type: "passkey",
      auth_session: options.authSession,
      authn_response: normalizeWebAuthnResponse(options.authnResponse),
    }),
  })
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to complete passkey enrollment: ${body.detail ?? res.statusText}`, res.status)
  }
  return (await res.json()) as EnrollResponse
}

export async function verifyAuthenticationMethod(id: string, body: VerifyBody): Promise<void> {
  const res = await callMyAccountApi(`/authentication-methods/${encodeURIComponent(id)}/verify`, {
    method: "POST",
    body: JSON.stringify(body),
  })
  if (!res.ok && res.status !== 204) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(`Failed to verify authentication method: ${errBody.detail || res.statusText}`, res.status)
  }
}

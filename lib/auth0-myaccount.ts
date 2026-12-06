import "server-only"
import { auth0, getDomain } from "@/lib/auth0"

export class MyAccountApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "MyAccountApiError"
  }
}

export const AUTH_METHODS_SCOPES = [
  "read:me:authentication_methods",
  "create:me:authentication_methods",
  "update:me:authentication_methods",
  "delete:me:authentication_methods",
].join(" ")

export const CA_SCOPES = [
  "read:me:connected_accounts",
  "create:me:connected_accounts",
  "delete:me:connected_accounts",
].join(" ")

export const PROFILE_SCOPES = ["read:me:profile", "update:me:profile"].join(" ")

export const CONSENTS_SCOPES = ["read:me:consents", "create:me:consents"].join(" ")

function getMyAccountDomain(): string {
  const override = process.env.AUTH0_MY_ACCOUNT_DOMAIN?.trim()
  if (override) {
    return override.replace(/^https?:\/\//, "").replace(/\/+$/, "")
  }
  return getDomain()
}

export function getAudience(): string {
  return `https://${getMyAccountDomain()}/me/`
}

function getBaseUrl(): string {
  return `https://${getMyAccountDomain()}/me/v1`
}

export async function getMyAccountToken(
  scope: string = AUTH_METHODS_SCOPES,
  refresh: boolean = false,
): Promise<string> {
  if (!auth0) throw new MyAccountApiError("Auth0 is not configured")
  try {
    const result = await auth0.getAccessToken({
      audience: getAudience(),
      scope,
      refresh,
    })
    return result.token
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error"
    console.error("[my-account] getMyAccountToken failed", { scope, message })
    throw new MyAccountApiError(
      `Could not obtain My Account API token (${message}). Check that the My Account API is activated and Multi-Resource Refresh Tokens are configured for this application.`,
    )
  }
}

async function callMyAccountApi(
  path: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
  scope?: string,
  refresh?: boolean,
): Promise<Response> {
  const accessToken = await getMyAccountToken(scope, refresh)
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

const NO_AUTHENTICATORS_ERROR = "https://auth0.com/api-errors/A0E-400-0001"

async function readErrorBody(
  res: Response,
): Promise<{ type?: string; title?: string; detail?: string }> {
  try {
    return (await res.clone().json()) as {
      type?: string
      title?: string
      detail?: string
    }
  } catch {
    return {}
  }
}

function normalizeWebAuthnResponse(authnResponse: unknown): unknown {
  if (!authnResponse || typeof authnResponse !== "object") return authnResponse
  return authnResponse
}

// ── Authentication Methods (2FA / Passkeys / Password / Push) ───────────────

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

export type EnrollmentType =
  | "totp"
  | "passkey"
  | "phone"
  | "password"
  | "push-notification"

export interface PasswordPolicy {
  complexity?: {
    min_length?: number
    character_types?: Array<"uppercase" | "lowercase" | "number" | "special">
    character_type_rule?: "all" | "three_of_four"
  }
  history?: { active?: boolean; size?: number }
  dictionary?: { active?: boolean }
  [key: string]: unknown
}

export interface EnrollResponse {
  id: string
  type: string
  barcode_uri?: string
  secret?: string
  authn_params_public_key?: unknown
  policy?: PasswordPolicy
  auth_session?: string
  [key: string]: unknown
}

export type VerifyBody =
  | { auth_session?: string; otp_code: string }
  | { auth_session?: string; authn_response: unknown }
  | { auth_session?: string; new_password: string }
  | { auth_session: string }

export interface VerifyResponse {
  id?: string
  type?: string
  confirmed?: boolean
  [key: string]: unknown
}

export async function listAuthenticationMethods(): Promise<AuthenticationMethod[]> {
  const res = await callMyAccountApi("/authentication-methods")
  if (!res.ok) {
    if (res.status === 400) {
      const body = await readErrorBody(res)
      if (body.type === NO_AUTHENTICATORS_ERROR) return []
    }
    throw new MyAccountApiError(
      `Failed to list authentication methods: ${res.status} ${res.statusText}`,
      res.status,
    )
  }
  const data = (await res.json()) as
    | AuthenticationMethod[]
    | { authentication_methods?: AuthenticationMethod[] }
  return Array.isArray(data) ? data : data.authentication_methods ?? []
}

export async function enrollAuthenticationMethod(input: {
  type: EnrollmentType
  name?: string
  phone_number?: string
  preferred_authentication_method?: "sms" | "voice"
  use_exclude_credentials?: boolean
}): Promise<EnrollResponse> {
  const res = await callMyAccountApi("/authentication-methods", {
    method: "POST",
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to enroll authentication method: ${body.detail || res.statusText}`,
      res.status,
    )
  }
  const data = (await res.json()) as EnrollResponse
  if (!data.id) {
    const location = res.headers.get("location")
    if (location) {
      const pathname = new URL(location, getBaseUrl()).pathname
      const idFromLocation = decodeURIComponent(pathname.split("/").pop() ?? "")
      if (idFromLocation) data.id = idFromLocation
    }
  }
  return data
}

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
    throw new MyAccountApiError(
      `Failed to complete passkey enrollment: ${body.detail ?? res.statusText}`,
      res.status,
    )
  }
  return (await res.json()) as EnrollResponse
}

export async function verifyAuthenticationMethod(
  id: string,
  body: VerifyBody,
): Promise<VerifyResponse> {
  const res = await callMyAccountApi(
    `/authentication-methods/${encodeURIComponent(id)}/verify`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  )
  if (!res.ok && res.status !== 204) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to verify authentication method: ${errBody.detail || res.statusText}`,
      res.status,
    )
  }
  if (res.status === 204) return {}
  try {
    return (await res.clone().json()) as VerifyResponse
  } catch {
    return {}
  }
}

export async function deleteAuthenticationMethod(id: string): Promise<void> {
  const res = await callMyAccountApi(
    `/authentication-methods/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  )
  if (!res.ok && res.status !== 204) {
    throw new MyAccountApiError(
      `Failed to delete authentication method: ${res.status} ${res.statusText}`,
      res.status,
    )
  }
}

// ── Connected Accounts (Token Vault) ────────────────────────────────────────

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

export interface InitiateConnectResponse {
  auth_session: string
  connect_uri: string
  connect_params?: { ticket: string }
  expires_in: number
}

export interface CompleteConnectResponse {
  id: string
  connection: string
  created_at: string
  scopes: string[]
  access_type: string
}

export function buildConnectUrl(response: InitiateConnectResponse): string {
  const url = new URL(response.connect_uri)
  if (response.connect_params?.ticket) {
    url.searchParams.set("ticket", response.connect_params.ticket)
  }
  return url.toString()
}

export async function listConnections(): Promise<ConnectedAccountsConnection[]> {
  const res = await callMyAccountApi("/connected-accounts/connections", undefined, CA_SCOPES)
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to list connections: ${errBody.detail ?? res.statusText}`,
      res.status,
    )
  }
  const data = (await res.json()) as { connections?: ConnectedAccountsConnection[] }
  return data.connections ?? []
}

export async function listConnectedAccounts(
  connection?: string,
): Promise<ConnectedAccount[]> {
  const path = connection
    ? `/connected-accounts/accounts?connection=${encodeURIComponent(connection)}`
    : "/connected-accounts/accounts"
  const res = await callMyAccountApi(path, undefined, CA_SCOPES)
  if (!res.ok) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to list connected accounts: ${errBody.detail ?? res.statusText}`,
      res.status,
    )
  }
  const data = (await res.json()) as { accounts?: ConnectedAccount[] }
  return data.accounts ?? []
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

export async function deleteConnectedAccount(id: string): Promise<void> {
  const res = await callMyAccountApi(
    `/connected-accounts/accounts/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    CA_SCOPES,
  )
  if (!res.ok && res.status !== 204) {
    const errBody = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to disconnect account: ${errBody.detail ?? res.statusText}`,
      res.status,
    )
  }
}

// ── Profile ─────────────────────────────────────────────────────────────────

export interface ProfilePolicyEntry {
  access: "read_write" | "read_only"
  source: "user" | "idp" | "system"
  reason?: string
}

export type ProfilePolicy = Record<string, ProfilePolicyEntry>

export interface Profile {
  given_name?: string
  family_name?: string
  name?: string
  nickname?: string
  picture?: string
  email?: string
  email_verified?: boolean
  phone_number?: string
  phone_verified?: boolean
  username?: string
  created_at?: string
  updated_at?: string
  user_id?: string
  profile_policy?: ProfilePolicy
  attributes?: Record<string, unknown>
}

export interface UpdateProfileInput {
  given_name?: string
  family_name?: string
  name?: string
  nickname?: string
  picture?: string
  attributes?: Record<string, unknown>
}

const PROFILE_FIELDS = [
  "given_name",
  "family_name",
  "name",
  "nickname",
  "picture",
  "email",
  "email_verified",
  "phone_number",
  "phone_verified",
  "username",
  "attributes",
  "created_at",
  "updated_at",
  "user_id",
  "profile_policy",
].join(",")

export async function getProfile(): Promise<Profile> {
  const res = await callMyAccountApi(
    `/profile?fields=${PROFILE_FIELDS}&include_fields=true`,
    undefined,
    PROFILE_SCOPES,
  )
  const rawBody = await res.clone().text()
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to get profile: ${body.detail ?? body.title ?? res.statusText}`,
      res.status,
    )
  }
  return JSON.parse(rawBody) as Profile
}

export async function updateProfile(input: UpdateProfileInput): Promise<Profile> {
  const res = await callMyAccountApi(
    "/profile",
    { method: "PATCH", body: JSON.stringify(input) },
    PROFILE_SCOPES,
  )
  const rawBody = await res.clone().text()
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to update profile: ${body.detail ?? body.title ?? res.statusText}`,
      res.status,
    )
  }
  return JSON.parse(rawBody) as Profile
}

// ── Consents ────────────────────────────────────────────────────────────────

export interface ConsentDetails {
  binding_message?: string
  audience?: string
  scope?: string[]
  authorization_details?: Array<{ type: string; [key: string]: unknown }>
}

export interface Consent {
  id: string
  client_id: string
  requested_details: ConsentDetails
  created_at: string
  expires_at: string
  challenge?: string
}

export type ConsentDecision = "approve" | "deny"

export interface ConsentDecisionResult {
  consent_id: string
  status: "approved" | "denied"
}

export async function listConsents(): Promise<Consent[]> {
  const res = await callMyAccountApi("/consents", undefined, CONSENTS_SCOPES)
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to list consents: ${body.detail ?? res.statusText}`,
      res.status,
    )
  }
  const data = (await res.json()) as { consents?: Consent[] }
  return data.consents ?? []
}

export async function getConsent(consentId: string): Promise<Consent> {
  const res = await callMyAccountApi(
    `/consents/${encodeURIComponent(consentId)}`,
    undefined,
    CONSENTS_SCOPES,
  )
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to get consent: ${body.detail ?? res.statusText}`,
      res.status,
    )
  }
  return (await res.json()) as Consent
}

export async function decideConsent(
  consentId: string,
  decision: ConsentDecision,
): Promise<ConsentDecisionResult> {
  const res = await callMyAccountApi(
    `/consents/${encodeURIComponent(consentId)}/decide`,
    { method: "POST", body: JSON.stringify({ decision }) },
    CONSENTS_SCOPES,
  )
  if (!res.ok) {
    const body = await readErrorBody(res)
    throw new MyAccountApiError(
      `Failed to decide consent: ${body.detail ?? res.statusText}`,
      res.status,
    )
  }
  const rawBody = await res.text()
  if (!rawBody) {
    return {
      consent_id: consentId,
      status: decision === "approve" ? "approved" : "denied",
    }
  }
  try {
    return JSON.parse(rawBody) as ConsentDecisionResult
  } catch {
    return {
      consent_id: consentId,
      status: decision === "approve" ? "approved" : "denied",
    }
  }
}

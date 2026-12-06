export const PROFILE_SCOPES = ["read:me:profile", "update:me:profile"].join(" ")
export const CONSENTS_SCOPES = ["read:me:consents", "create:me:consents"].join(" ")

export type EnrollmentType = "totp" | "passkey" | "phone" | "password" | "push-notification"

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

// ── Profile ───────────────────────────────────────────────────────────────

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

// ── Consents ──────────────────────────────────────────────────────────────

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
    return { consent_id: consentId, status: decision === "approve" ? "approved" : "denied" }
  }
  try {
    return JSON.parse(rawBody) as ConsentDecisionResult
  } catch {
    return { consent_id: consentId, status: decision === "approve" ? "approved" : "denied" }
  }
}

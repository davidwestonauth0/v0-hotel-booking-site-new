import "server-only"
import { getDomain } from "@/lib/auth0"
import { fetchTokenWithDpop } from "@/lib/dpop"

function getClientId(): string {
  const clientId = process.env.AUTH0_CLIENT_ID ?? ""
  if (!clientId) throw new Error("AUTH0_CLIENT_ID is not configured")
  return clientId
}

export interface TokenResponse {
  access_token: string
  id_token?: string
  refresh_token?: string
  token_type: string
  expires_in: number
  scope?: string
}

export type PasskeyVerificationIdentifier = "email" | "phone"

export interface PasskeyStartResponse {
  auth_session: string
  authn_params_public_key: unknown
  verification_required?: PasskeyVerificationIdentifier[]
}

export class PasskeyVerificationRetryableError extends Error {
  constructor(
    message: string,
    readonly authSession: string,
    readonly verificationRequired: PasskeyVerificationIdentifier[],
  ) {
    super(message)
    this.name = "PasskeyVerificationRetryableError"
  }
}

export class PasskeyMfaRequiredError extends Error {
  constructor(message: string, readonly mfaToken: string) {
    super(message)
    this.name = "PasskeyMfaRequiredError"
  }
}

function normalizeAuthnResponse(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw
  const cred = raw as Record<string, unknown>
  const resp = cred.response as Record<string, unknown> | undefined
  if (!resp || typeof resp !== "object") return raw
  const { publicKey: _pk, publicKeyAlgorithm: _alg, authenticatorData: _ad, ...standardResp } = resp
  return { ...cred, response: standardResp }
}

export async function startPasskeyRegistration(options: {
  email?: string
  name?: string
}): Promise<PasskeyStartResponse> {
  const body: Record<string, unknown> = { client_id: getClientId() }
  if (process.env.AUTH0_CLIENT_SECRET) body.client_secret = process.env.AUTH0_CLIENT_SECRET
  if (process.env.AUTH0_PASSKEY_REALM) body.realm = process.env.AUTH0_PASSKEY_REALM
  const profile: Record<string, string> = {}
  if (options.email) profile.email = options.email
  if (options.name) profile.name = options.name
  if (Object.keys(profile).length > 0) body.user_profile = profile

  const res = await fetch(`https://${getDomain()}/passkey/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string }
    throw new Error(err.error_description ?? err.error ?? `Passkey start failed (${res.status})`)
  }

  return (await res.json()) as PasskeyStartResponse
}

export async function completePasskeyRegistration(options: {
  authSession: string
  authnResponse: unknown
  scope?: string
  verification?: Partial<Record<PasskeyVerificationIdentifier, string>>
}): Promise<TokenResponse> {
  const body: Record<string, unknown> = {
    grant_type: "urn:okta:params:oauth:grant-type:webauthn",
    client_id: getClientId(),
    auth_session: options.authSession,
    authn_response: normalizeAuthnResponse(
      typeof options.authnResponse === "string"
        ? JSON.parse(options.authnResponse)
        : options.authnResponse,
    ),
    scope: options.scope ?? "openid profile email",
  }
  if (options.verification && Object.keys(options.verification).length > 0) {
    body.verification = options.verification
  }
  if (process.env.AUTH0_CLIENT_SECRET) body.client_secret = process.env.AUTH0_CLIENT_SECRET
  if (process.env.AUTH0_PASSKEY_REALM) body.realm = process.env.AUTH0_PASSKEY_REALM

  const res = await fetchTokenWithDpop(`https://${getDomain()}/oauth/token`, body)

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      error?: string
      error_description?: string
      auth_session?: string
      verification_required?: PasskeyVerificationIdentifier[]
      mfa_token?: string
    }
    if (err.error === "invalid_grant" && err.auth_session && err.verification_required?.length) {
      throw new PasskeyVerificationRetryableError(
        err.error_description ?? "One or more verification codes were incorrect",
        err.auth_session,
        err.verification_required,
      )
    }
    if (err.error === "mfa_required" && err.mfa_token) {
      throw new PasskeyMfaRequiredError(err.error_description ?? "MFA required", err.mfa_token)
    }
    throw new Error(
      err.error_description ?? err.error ?? `Passkey registration complete failed (${res.status})`,
    )
  }

  return (await res.json()) as TokenResponse
}

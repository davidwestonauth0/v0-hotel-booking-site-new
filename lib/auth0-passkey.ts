import "server-only"
import { getDomain } from "@/lib/auth0"
import { fetchTokenWithDpop } from "@/lib/dpop"

function getClientId(): string {
  const clientId = process.env.AUTH0_CLIENT_ID ?? ""
  if (!clientId) throw new Error("AUTH0_CLIENT_ID is not configured")
  return clientId
}

export interface PasskeyTokenResponse {
  access_token: string
  id_token?: string
  refresh_token?: string
  token_type: string
  expires_in: number
  scope?: string
}

export interface PasskeyStartResponse {
  auth_session: string
  // Standard WebAuthn PublicKeyCredentialCreationOptions — must be forwarded
  // to the browser for navigator.credentials.create().
  authn_params_public_key: unknown
}

// POST /passkey/register — starts a new-user native passkey registration
// ceremony. Returns the WebAuthn creation options the browser must process
// with navigator.credentials.create(), plus an auth_session to pass to
// completePasskeyRegistration once the browser ceremony is done.
export async function startPasskeyRegistration(options: {
  email?: string
  name?: string
}): Promise<PasskeyStartResponse> {
  const body: Record<string, unknown> = { client_id: getClientId() }
  if (process.env.AUTH0_CLIENT_SECRET) body.client_secret = process.env.AUTH0_CLIENT_SECRET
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
    const err = (await res.json().catch(() => ({}))) as {
      error?: string
      error_description?: string
      message?: string
    }
    throw new Error(
      err.error_description ?? err.error ?? err.message ?? `Passkey registration start failed (${res.status})`,
    )
  }

  return res.json() as Promise<PasskeyStartResponse>
}

// Strip non-standard @simplewebauthn fields Auth0 rejects (publicKey,
// publicKeyAlgorithm, authenticatorData aren't part of the standard
// AuthenticatorAttestationResponseJSON spec).
function normalizeAuthnResponse(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw
  const cred = raw as Record<string, unknown>
  const resp = cred.response as Record<string, unknown> | undefined
  if (!resp || typeof resp !== "object") return raw
  const { publicKey: _pk, publicKeyAlgorithm: _alg, authenticatorData: _ad, ...standardResp } = resp
  return { ...cred, response: standardResp }
}

// POST /oauth/token with the WebAuthn passkey grant — exchanges the
// browser's credential response for tokens, completing new-user
// registration. Do NOT include an audience: Auth0's WebAuthn grant rejects
// requests that carry a resource indicator.
export async function completePasskeyRegistration(options: {
  authSession: string
  // The raw object returned by startRegistration() — passed as-is.
  authnResponse: unknown
  scope?: string
}): Promise<PasskeyTokenResponse> {
  const body: Record<string, unknown> = {
    grant_type: "urn:okta:params:oauth:grant-type:webauthn",
    client_id: getClientId(),
    auth_session: options.authSession,
    authn_response: normalizeAuthnResponse(
      typeof options.authnResponse === "string" ? JSON.parse(options.authnResponse) : options.authnResponse,
    ),
    scope: options.scope ?? "openid profile email",
  }
  if (process.env.AUTH0_CLIENT_SECRET) body.client_secret = process.env.AUTH0_CLIENT_SECRET

  const res = await fetchTokenWithDpop(`https://${getDomain()}/oauth/token`, body)

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string }
    throw new Error(err.error_description ?? err.error ?? `Passkey registration complete failed (${res.status})`)
  }

  return res.json() as Promise<PasskeyTokenResponse>
}

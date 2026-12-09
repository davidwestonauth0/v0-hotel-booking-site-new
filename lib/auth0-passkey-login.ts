import "server-only"
import { getDomain } from "@/lib/auth0"
import { fetchTokenWithDpop } from "@/lib/dpop"
import { bridgeRefreshTokenToSessionUrl } from "@/lib/auth0-session-bridge"

export class PasskeyLoginError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "PasskeyLoginError"
  }
}

function getClientId(): string {
  const clientId = process.env.AUTH0_CLIENT_ID ?? ""
  if (!clientId) throw new PasskeyLoginError("AUTH0_CLIENT_ID is not configured")
  return clientId
}

export interface PasskeyLoginChallenge {
  authSession: string
  authnParamsPublicKey: unknown
}

export async function startPasskeyLogin(): Promise<PasskeyLoginChallenge> {
  const res = await fetch(`https://${getDomain()}/passkey/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: getClientId(),
      client_secret: process.env.AUTH0_CLIENT_SECRET ?? "",
      ...(process.env.AUTH0_PASSKEY_REALM ? { realm: process.env.AUTH0_PASSKEY_REALM } : {}),
    }),
  })

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string }
    throw new PasskeyLoginError(
      err.error_description ?? err.error ?? `Passkey challenge failed (${res.status})`,
      res.status,
    )
  }

  const data = (await res.json()) as { auth_session?: string; authn_params_public_key?: unknown }
  if (!data.auth_session || !data.authn_params_public_key) {
    throw new PasskeyLoginError(
      "Passkey challenge response is missing auth_session or authn_params_public_key",
    )
  }
  return { authSession: data.auth_session, authnParamsPublicKey: data.authn_params_public_key }
}

export async function completePasskeyLogin(options: {
  authSession: string
  authnResponse: unknown
  returnTo: string
}): Promise<string> {
  const res = await fetchTokenWithDpop(`https://${getDomain()}/oauth/token`, {
    grant_type: "urn:okta:params:oauth:grant-type:webauthn",
    client_id: getClientId(),
    client_secret: process.env.AUTH0_CLIENT_SECRET ?? "",
    auth_session: options.authSession,
    authn_response:
      typeof options.authnResponse === "string"
        ? JSON.parse(options.authnResponse)
        : options.authnResponse,
    scope: "openid profile email offline_access",
    ...(process.env.AUTH0_PASSKEY_REALM ? { realm: process.env.AUTH0_PASSKEY_REALM } : {}),
  })

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string }
    throw new PasskeyLoginError(
      err.error_description ?? err.error ?? `Passkey login failed (${res.status})`,
      res.status,
    )
  }

  const tokens = (await res.json()) as { refresh_token?: string }
  if (!tokens.refresh_token) {
    throw new PasskeyLoginError("Passkey login did not return a refresh_token")
  }

  return bridgeRefreshTokenToSessionUrl(tokens.refresh_token, options.returnTo)
}

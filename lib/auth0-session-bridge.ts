import "server-only"
import { getDomain } from "@/lib/auth0"
import { fetchTokenWithDpop } from "@/lib/dpop"

async function sha256Base64Url(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest("SHA-256", data)
  let binary = ""
  for (const b of new Uint8Array(digest)) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function generateCodeVerifier(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export class SessionBridgeError extends Error {}

export async function bridgeRefreshTokenToSessionUrl(
  refreshToken: string,
  returnTo: string,
): Promise<string> {
  const codeVerifier = generateCodeVerifier()
  const codeChallenge = await sha256Base64Url(codeVerifier)
  const domain = getDomain()

  const sttRes = await fetchTokenWithDpop(`https://${domain}/oauth/token`, {
    grant_type: "refresh_token",
    client_id: process.env.AUTH0_CLIENT_ID ?? "",
    client_secret: process.env.AUTH0_CLIENT_SECRET ?? "",
    refresh_token: refreshToken,
    audience: `urn:${domain}:session_transfer`,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  })

  if (!sttRes.ok) {
    const errText = await sttRes.text().catch(() => "")
    throw new SessionBridgeError(`Session transfer grant failed (${sttRes.status}): ${errText}`)
  }

  const sttBody = (await sttRes.json()) as { access_token?: string }
  if (!sttBody.access_token) {
    throw new SessionBridgeError("No session_transfer_token in response")
  }

  const params = new URLSearchParams({
    stt: sttBody.access_token,
    cv: codeVerifier,
    returnTo,
  })
  return `/api/auth/passkey/session?${params.toString()}`
}

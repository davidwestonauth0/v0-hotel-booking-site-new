import "server-only"
import { Auth0AI, getAccessTokenFromTokenVault } from "@auth0/ai-vercel"
import { AccessTokenForConnectionError } from "@auth0/nextjs-auth0/errors"
import type { TokenResponse } from "@auth0/ai"

import { auth0 } from "@/lib/auth0"

async function getGoogleConnectionToken(): Promise<TokenResponse | undefined> {
  if (!auth0) return undefined
  try {
    const result = await auth0.getAccessTokenForConnection({ connection: "google-oauth2" })
    const expiresIn = result.expiresAt ? Math.max(0, result.expiresAt - Math.floor(Date.now() / 1000)) : 3600
    return {
      access_token: result.token,
      scope: "openid https://www.googleapis.com/auth/calendar.events",
      expires_in: expiresIn,
      id_token: "",
    } satisfies TokenResponse
  } catch (err) {
    if (err instanceof AccessTokenForConnectionError) {
      // No linked Google account, missing refresh token, or exchange failed.
      // Returning undefined makes the SDK throw a TokenVaultInterrupt so the
      // UI can render the "Connect Google Calendar" widget.
      return undefined
    }
    throw err
  }
}

const auth0AI = new Auth0AI()

export const withCalendar = auth0AI.withTokenVault({
  connection: "google-oauth2",
  // offline_access tells Auth0 to request access_type=offline from Google so
  // a refresh token is issued and stored in Token Vault.
  scopes: ["openid", "offline_access", "https://www.googleapis.com/auth/calendar.events"],
  accessToken: getGoogleConnectionToken,
})

export const getGoogleAccessToken = async () => getAccessTokenFromTokenVault()

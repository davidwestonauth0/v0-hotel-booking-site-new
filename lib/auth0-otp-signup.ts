import "server-only"
import { headers } from "next/headers"
import { getDomain } from "@/lib/auth0"
import { fetchTokenWithDpop } from "@/lib/dpop"
import { bridgeRefreshTokenToSessionUrl } from "@/lib/auth0-session-bridge"
import { markEmailVerified } from "@/lib/auth0-management"

async function getRequestClientIp(): Promise<string | null> {
  const h = await headers()
  const raw =
    h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? h.get("x-real-ip")
  return raw?.split(",")[0]?.trim() || null
}

export class OtpSignupError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "OtpSignupError"
  }
}

function getClientId(): string {
  const clientId = process.env.AUTH0_CLIENT_ID ?? ""
  if (!clientId) throw new OtpSignupError("AUTH0_CLIENT_ID is not configured")
  return clientId
}

function getConnection(): string {
  return process.env.AUTH0_DB_CONNECTION || "Username-Password-Authentication"
}

export async function startOtpChallenge(options: {
  email: string
  allowSignup: boolean
}): Promise<{ authSession: string }> {
  const clientIp = await getRequestClientIp()
  const res = await fetch(`https://${getDomain()}/otp/challenge`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(clientIp ? { "auth0-forwarded-for": clientIp } : {}),
    },
    body: JSON.stringify({
      client_id: getClientId(),
      client_secret: process.env.AUTH0_CLIENT_SECRET ?? "",
      connection: getConnection(),
      email: options.email,
      allow_signup: options.allowSignup ? "true" : "false",
    }),
  })

  const text = await res.text()
  const parsed = (() => {
    try {
      return text ? (JSON.parse(text) as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  })()

  if (!res.ok) {
    const err = parsed as { error?: string; error_description?: string }
    throw new OtpSignupError(
      err.error_description ?? err.error ?? `OTP challenge failed (${res.status})`,
      res.status,
    )
  }

  const data = parsed as { auth_session?: string }
  if (!data.auth_session) {
    throw new OtpSignupError("Missing auth_session in OTP challenge response")
  }
  return { authSession: data.auth_session }
}

export async function verifyOtpAndBridgeSession(options: {
  authSession: string
  otp: string
  returnTo: string
  /** Runs with the Auth0 user id BEFORE the session-transfer redirect is built. */
  onVerified?: (sub: string) => Promise<void>
}): Promise<string> {
  const clientIp = await getRequestClientIp()
  const res = await fetchTokenWithDpop(
    `https://${getDomain()}/oauth/token`,
    {
      grant_type: "http://auth0.com/oauth/grant-type/passwordless/otp",
      client_id: getClientId(),
      client_secret: process.env.AUTH0_CLIENT_SECRET ?? "",
      auth_session: options.authSession,
      otp: options.otp,
      scope: "openid profile email offline_access",
    },
    clientIp ? { "auth0-forwarded-for": clientIp } : undefined,
  )

  const text = await res.text()
  const parsed = (() => {
    try {
      return text ? (JSON.parse(text) as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  })()

  if (!res.ok) {
    const err = parsed as { error?: string; error_description?: string }
    throw new OtpSignupError(
      err.error_description ?? err.error ?? `OTP verification failed (${res.status})`,
      res.status,
    )
  }

  const tokens = parsed as { refresh_token?: string; id_token?: string }
  if (!tokens.refresh_token) {
    throw new OtpSignupError("OTP verification did not return a refresh_token")
  }

  if (tokens.id_token) {
    try {
      const payload = JSON.parse(
        Buffer.from(tokens.id_token.split(".")[1] ?? "", "base64url").toString("utf8"),
      ) as { sub?: string }
      if (payload.sub) {
        await markEmailVerified(payload.sub)
        if (options.onVerified) {
          await options.onVerified(payload.sub)
        }
      }
    } catch (err) {
      console.error("[otp-signup] markEmailVerified / onVerified failed:", err)
    }
  }

  return bridgeRefreshTokenToSessionUrl(tokens.refresh_token, options.returnTo)
}

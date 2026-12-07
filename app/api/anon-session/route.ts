import { NextRequest, NextResponse } from "next/server"
import { hkdf } from "@panva/hkdf"
import * as jose from "jose"
import { getDomain, BOOKINGS_AUDIENCE } from "@/lib/auth0"

export const dynamic = "force-dynamic"

const COOKIE_NAME = "auth0_anon"
const COOKIE_MAX_AGE_SECONDS = 86400 // 24h — matches Auth0's session_expires_in
const ANON_SESSION_SCOPE = "hotels:read hotels:write"

// ── Cookie crypto ─────────────────────────────────────────────────────────

async function deriveKey(): Promise<Uint8Array> {
  const secret = process.env.AUTH0_SECRET || "a-long-secret-value-for-development-only"
  return hkdf("sha256", secret, "", "JWE CEK", 32)
}

interface AnonCookiePayload {
  session_token: string
  access_token: string
  expires_at: number
  metadata?: Record<string, string>
}

async function readAnonCookie(request: NextRequest): Promise<AnonCookiePayload | null> {
  const value = request.cookies.get(COOKIE_NAME)?.value
  if (!value) return null
  try {
    const key = await deriveKey()
    const { payload } = await jose.jwtDecrypt(value, key, { clockTolerance: 15 })
    return payload as unknown as AnonCookiePayload
  } catch (err) {
    console.warn("[anon-session] Failed to decrypt existing auth0_anon cookie:", {
      error: err instanceof Error ? err.message : String(err),
    })
    return null
  }
}

function setCookieOnResponse(response: NextResponse, encryptedValue: string): void {
  response.cookies.set(COOKIE_NAME, encryptedValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE_SECONDS,
    path: "/",
  })
}

async function writeAnonCookie(
  response: NextResponse,
  payload: AnonCookiePayload,
): Promise<void> {
  const key = await deriveKey()
  const epoch = Math.floor(Date.now() / 1000)
  const encrypted = await new jose.EncryptJWT(payload as unknown as jose.JWTPayload)
    .setProtectedHeader({ enc: "A256GCM", alg: "dir" })
    .setExpirationTime(epoch + COOKIE_MAX_AGE_SECONDS)
    .encrypt(key)
  setCookieOnResponse(response, encrypted)
}

// ── Auth0 /anonymous/token calls ──────────────────────────────────────────

async function anonTokenRequest(
  debugId: string,
  body: Record<string, unknown>,
): Promise<{ res: Response; debugMeta: Record<string, unknown> }> {
  const domain = getDomain()
  const hasDedicatedClientId = Boolean(process.env.NEXT_PUBLIC_AUTH0_ANONYMOUS_CLIENT_ID)
  const clientId =
    process.env.NEXT_PUBLIC_AUTH0_ANONYMOUS_CLIENT_ID ?? process.env.AUTH0_CLIENT_ID ?? ""
  const clientSecret = !hasDedicatedClientId ? process.env.AUTH0_CLIENT_SECRET : undefined
  const url = `https://${domain}/anonymous/token`

  const debugMeta = {
    debugId,
    url,
    clientIdSource: hasDedicatedClientId
      ? "NEXT_PUBLIC_AUTH0_ANONYMOUS_CLIENT_ID"
      : "AUTH0_CLIENT_ID (fallback)",
    clientIdPrefix: clientId ? `${clientId.slice(0, 6)}…` : "(empty)",
    hasClientSecret: Boolean(clientSecret),
    audience: body.audience ?? "(unset)",
    scope: body.scope ?? "(unset)",
    hasSessionToken: Boolean(body.session_token),
    hasMetadata: Boolean(body.metadata),
  }

  console.log(`[anon-session:${debugId}] Sending /anonymous/token request`, debugMeta)

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret } : {}),
      ...body,
    }),
  })

  return { res, debugMeta }
}

type AnonTokenResponse = {
  access_token: string
  session_token?: string
  expires_in: number
  metadata?: Record<string, string>
}

// ── Route handlers ────────────────────────────────────────────────────────

// GET — read the current anonymous session (without creating one).
// Returns 204 if none exists; used by the debug widget.
export async function GET(request: NextRequest) {
  const existing = await readAnonCookie(request)
  if (!existing) return new NextResponse(null, { status: 204 })
  return NextResponse.json({
    accessToken: existing.access_token,
    expiresAt: existing.expires_at,
    metadata: existing.metadata ?? null,
  })
}

// POST { metadata?: Record<string, string> }
// Creates a new anonymous session if none exists, or updates metadata on the
// existing one.
export async function POST(request: NextRequest) {
  const debugId = crypto.randomUUID().slice(0, 8)
  const body = (await request.json().catch(() => ({}))) as {
    metadata?: Record<string, string>
  }
  const patch = body.metadata ?? {}

  const existing = await readAnonCookie(request)
  console.log(`[anon-session:${debugId}] POST received`, {
    hasExistingCookie: Boolean(existing),
    patchKeys: Object.keys(patch),
  })

  if (existing?.session_token) {
    // UPDATE path — merge metadata and send update request to Auth0
    const merged = { ...(existing.metadata ?? {}), ...patch }
    const shouldUpdate = Object.keys(patch).length > 0

    if (shouldUpdate) {
      const { res: tokenRes, debugMeta } = await anonTokenRequest(debugId, {
        session_token: existing.session_token,
        audience: BOOKINGS_AUDIENCE || undefined,
        scope: ANON_SESSION_SCOPE,
        metadata: merged,
      })
      if (tokenRes.ok) {
        const data = (await tokenRes.json()) as AnonTokenResponse
        const updated: AnonCookiePayload = {
          session_token: data.session_token ?? existing.session_token,
          access_token: data.access_token ?? existing.access_token,
          expires_at:
            Math.floor(Date.now() / 1000) + (data.expires_in ?? COOKIE_MAX_AGE_SECONDS),
          metadata: data.metadata ?? merged,
        }
        const response = NextResponse.json({ metadata: updated.metadata })
        await writeAnonCookie(response, updated)
        return response
      }

      const rawError = await tokenRes.text().catch(() => "(unreadable)")
      console.error(`[anon-session:${debugId}] UPDATE failed`, {
        ...debugMeta,
        status: tokenRes.status,
        statusText: tokenRes.statusText,
        rawError,
      })
    }

    return NextResponse.json({ metadata: existing.metadata ?? {} })
  }

  // CREATE path — no existing session
  const metadata = Object.keys(patch).length > 0 ? patch : undefined
  const { res: tokenRes, debugMeta } = await anonTokenRequest(debugId, {
    audience: BOOKINGS_AUDIENCE || undefined,
    scope: ANON_SESSION_SCOPE,
    ...(metadata ? { metadata } : {}),
  })

  if (!tokenRes.ok) {
    const rawError = await tokenRes.text().catch(() => "(unreadable)")
    let parsedError: { error?: string; error_description?: string } = {}
    try {
      parsedError = JSON.parse(rawError) as {
        error?: string
        error_description?: string
      }
    } catch {
      // non-JSON response
    }

    console.error(`[anon-session:${debugId}] CREATE failed`, {
      ...debugMeta,
      status: tokenRes.status,
      statusText: tokenRes.statusText,
      parsedError,
      rawError,
    })

    return NextResponse.json(
      {
        error:
          parsedError.error_description ??
          parsedError.error ??
          `Anonymous session creation failed (${tokenRes.status})`,
        debug: {
          ...debugMeta,
          upstreamStatus: tokenRes.status,
          upstreamStatusText: tokenRes.statusText,
          upstreamBody: rawError,
        },
      },
      { status: tokenRes.status },
    )
  }

  const data = (await tokenRes.json()) as AnonTokenResponse
  const payload: AnonCookiePayload = {
    session_token: data.session_token!,
    access_token: data.access_token,
    expires_at:
      Math.floor(Date.now() / 1000) + (data.expires_in ?? COOKIE_MAX_AGE_SECONDS),
    metadata: data.metadata ?? metadata,
  }

  console.log(`[anon-session:${debugId}] CREATE succeeded`, {
    hasAccessToken: Boolean(payload.access_token),
    hasSessionToken: Boolean(payload.session_token),
    expiresAt: payload.expires_at,
  })

  const response = NextResponse.json({ metadata: payload.metadata ?? null })
  await writeAnonCookie(response, payload)
  return response
}

// DELETE — clear the anonymous session cookie
export async function DELETE() {
  const response = new NextResponse(null, { status: 204 })
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  })
  return response
}

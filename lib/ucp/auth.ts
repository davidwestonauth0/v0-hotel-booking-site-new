import "server-only"
import { createRemoteJWKSet, jwtVerify } from "jose"
import { NextResponse } from "next/server"
import {
  AUTH0_DOMAIN,
  UCP_AUDIENCE,
  UCP_METADATA_URL,
  ucpCorsHeaders,
} from "@/lib/ucp/config"

export interface UcpAccess {
  rawToken: string
  sub: string
  scopes: string[]
  isGuestM2M: boolean
  claims: Record<string, unknown>
}

let jwksCache: ReturnType<typeof createRemoteJWKSet> | null = null

function getJwks() {
  if (!jwksCache) {
    jwksCache = createRemoteJWKSet(new URL(`https://${AUTH0_DOMAIN}/.well-known/jwks.json`))
  }
  return jwksCache
}

function challengeResponse(
  status: 401 | 403,
  error: string,
  description: string,
  requiredScopes: string[],
) {
  const scopePart = requiredScopes.length ? `, scope="${requiredScopes.join(" ")}"` : ""
  return NextResponse.json(
    { error, error_description: description },
    {
      status,
      headers: {
        ...ucpCorsHeaders,
        "WWW-Authenticate": `Bearer resource_metadata="${UCP_METADATA_URL}", error="${error}", error_description="${description.replace(/"/g, "'")}"${scopePart}`,
      },
    },
  )
}

export async function verifyUcpRequest(
  request: Request,
  requiredScopes: string[] = [],
): Promise<{ ok: true; access: UcpAccess } | { ok: false; response: NextResponse }> {
  if (!AUTH0_DOMAIN || !UCP_AUDIENCE) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "server_error", message: "UCP_AUDIENCE is not configured." },
        { status: 500, headers: ucpCorsHeaders },
      ),
    }
  }

  const authHeader = request.headers.get("authorization") ?? ""
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  if (!match) {
    return {
      ok: false,
      response: challengeResponse(
        401,
        "invalid_token",
        "Missing Bearer access token",
        requiredScopes,
      ),
    }
  }

  const rawToken = match[1].trim()
  try {
    const { payload } = await jwtVerify(rawToken, getJwks(), {
      issuer: `https://${AUTH0_DOMAIN}/`,
      audience: UCP_AUDIENCE,
    })

    const sub = typeof payload.sub === "string" ? payload.sub : ""
    if (!sub) {
      return {
        ok: false,
        response: challengeResponse(401, "invalid_token", "Token missing sub claim", requiredScopes),
      }
    }

    const scopeStr = typeof payload.scope === "string" ? payload.scope : ""
    const permissions = Array.isArray(payload.permissions)
      ? (payload.permissions as string[])
      : []
    const scopes = Array.from(new Set([...scopeStr.split(" ").filter(Boolean), ...permissions]))

    for (const needed of requiredScopes) {
      if (!scopes.includes(needed)) {
        return {
          ok: false,
          response: challengeResponse(
            403,
            "insufficient_scope",
            `Missing required scope: ${needed}`,
            requiredScopes,
          ),
        }
      }
    }

    const isGuestM2M = payload.gty === "client-credentials" || sub.endsWith("@clients")

    return {
      ok: true,
      access: {
        rawToken,
        sub,
        scopes,
        isGuestM2M,
        claims: payload as Record<string, unknown>,
      },
    }
  } catch (err) {
    return {
      ok: false,
      response: challengeResponse(
        401,
        "invalid_token",
        err instanceof Error ? err.message : "Invalid UCP access token",
        requiredScopes,
      ),
    }
  }
}

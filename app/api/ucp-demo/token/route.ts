import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { decodeJwt } from "jose"
import { AUTH0_DOMAIN, UCP_AUDIENCE, UCP_SUPPORTED_SCOPES } from "@/lib/ucp/config"

function formatSession(mode: "standard" | "streamlined" | "guest", token: string) {
  let claims: Record<string, unknown> = {}
  try {
    claims = decodeJwt(token) as Record<string, unknown>
  } catch {
    // ignore
  }
  return { connected: true, mode, claims, tokenPreview: `${token.slice(0, 24)}…` }
}

export async function GET() {
  const cookieStore = await cookies()
  const raw = cookieStore.get("ucp_demo_token")?.value
  if (!raw) return NextResponse.json({ connected: false })
  try {
    const parsed = JSON.parse(raw) as { mode: "standard" | "streamlined" | "guest"; token: string }
    return NextResponse.json(formatSession(parsed.mode, parsed.token))
  } catch {
    return NextResponse.json({ connected: false })
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    mode: "streamlined" | "guest"
    assertion?: string
    intent?: "check" | "get" | "create"
  }

  const clientId = process.env.UCP_DEMO_AGENT_CLIENT_ID || ""
  const clientSecret = process.env.UCP_DEMO_AGENT_CLIENT_SECRET || ""

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
  })

  if (body.mode === "guest") {
    params.set("grant_type", "client_credentials")
    params.set("audience", UCP_AUDIENCE)
    params.set("scope", "dev.ucp.shopping.checkout:manage")
  } else {
    params.set("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer")
    params.set("assertion", body.assertion || "")
    params.set("intent", body.intent || "get")
    params.set("scope", UCP_SUPPORTED_SCOPES.join(" "))
  }

  const res = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  })

  const data = await res.json().catch(() => ({}))
  if (res.ok && data.access_token) {
    const cookieStore = await cookies()
    cookieStore.set("ucp_demo_token", JSON.stringify({ mode: body.mode, token: data.access_token }), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 3600,
    })
    return NextResponse.json({ ...data, session: formatSession(body.mode, data.access_token) })
  }

  return NextResponse.json(data, { status: res.status })
}

export async function DELETE() {
  const cookieStore = await cookies()
  cookieStore.delete("ucp_demo_token")
  return NextResponse.json({ connected: false })
}

import { NextResponse } from "next/server"
import crypto from "crypto"
import { cookies } from "next/headers"
import { AUTH0_DOMAIN, UCP_SERVER_URL, UCP_SUPPORTED_SCOPES } from "@/lib/ucp/config"

function base64Url(buf: Buffer) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export async function GET() {
  const clientId = process.env.UCP_DEMO_AGENT_CLIENT_ID
  if (!AUTH0_DOMAIN || !clientId) {
    return NextResponse.redirect(`${UCP_SERVER_URL}/ucp-demo?error=UCP_DEMO_AGENT_CLIENT_ID+not+configured`)
  }

  const state = base64Url(crypto.randomBytes(16))
  const codeVerifier = base64Url(crypto.randomBytes(32))
  const codeChallenge = base64Url(crypto.createHash("sha256").update(codeVerifier).digest())

  const cookieStore = await cookies()
  cookieStore.set("ucp_demo_pkce", JSON.stringify({ state, codeVerifier }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  })

  const authorizeUrl = new URL(`https://${AUTH0_DOMAIN}/authorize`)
  authorizeUrl.searchParams.set("response_type", "code")
  authorizeUrl.searchParams.set("client_id", clientId)
  authorizeUrl.searchParams.set("redirect_uri", `${UCP_SERVER_URL}/api/ucp-demo/callback`)
  authorizeUrl.searchParams.set("scope", ["openid", "profile", "email", ...UCP_SUPPORTED_SCOPES].join(" "))
  authorizeUrl.searchParams.set("state", state)
  authorizeUrl.searchParams.set("code_challenge", codeChallenge)
  authorizeUrl.searchParams.set("code_challenge_method", "S256")

  return NextResponse.redirect(authorizeUrl.toString())
}

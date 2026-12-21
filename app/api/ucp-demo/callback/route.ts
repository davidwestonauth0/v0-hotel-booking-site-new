import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH0_DOMAIN, UCP_SERVER_URL } from "@/lib/ucp/config"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")
  const err = url.searchParams.get("error_description") || url.searchParams.get("error")

  if (err) {
    return NextResponse.redirect(`${UCP_SERVER_URL}/ucp-demo?error=${encodeURIComponent(err)}`)
  }

  const cookieStore = await cookies()
  const rawPkce = cookieStore.get("ucp_demo_pkce")?.value
  if (!code || !rawPkce) {
    return NextResponse.redirect(`${UCP_SERVER_URL}/ucp-demo?error=Missing+code+or+PKCE+state`)
  }

  const { state: expectedState, codeVerifier } = JSON.parse(rawPkce) as {
    state: string
    codeVerifier: string
  }
  if (state !== expectedState) {
    return NextResponse.redirect(`${UCP_SERVER_URL}/ucp-demo?error=Invalid+OAuth+state`)
  }

  const res = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: process.env.UCP_DEMO_AGENT_CLIENT_ID || "",
      client_secret: process.env.UCP_DEMO_AGENT_CLIENT_SECRET || "",
      code,
      code_verifier: codeVerifier,
      redirect_uri: `${UCP_SERVER_URL}/api/ucp-demo/callback`,
    }).toString(),
  })

  if (!res.ok) {
    const text = await res.text()
    return NextResponse.redirect(`${UCP_SERVER_URL}/ucp-demo?error=${encodeURIComponent(text)}`)
  }

  const json = (await res.json()) as { access_token: string }
  cookieStore.delete("ucp_demo_pkce")
  cookieStore.set("ucp_demo_token", JSON.stringify({ mode: "standard", token: json.access_token }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 3600,
  })

  return NextResponse.redirect(`${UCP_SERVER_URL}/ucp-demo`)
}

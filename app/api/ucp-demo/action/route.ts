import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { UCP_METADATA_URL, UCP_SERVER_URL } from "@/lib/ucp/config"
import { getFeaturedHotels } from "@/lib/hotels"

export async function POST(request: Request) {
  const { action, payload } = (await request.json()) as {
    action: "hotels" | "discovery" | "orders" | "checkout"
    payload?: Record<string, unknown>
  }

  if (action === "hotels") {
    const hotels = await getFeaturedHotels(6)
    return NextResponse.json({ data: hotels })
  }

  if (action === "discovery") {
    const [challengeRes, metaRes] = await Promise.all([
      fetch(`${UCP_SERVER_URL}/api/ucp/orders`, { cache: "no-store" }),
      fetch(UCP_METADATA_URL, { cache: "no-store" }),
    ])
    return NextResponse.json({
      challengeStatus: challengeRes.status,
      wwwAuthenticate: challengeRes.headers.get("www-authenticate"),
      metadata: await metaRes.json().catch(() => null),
    })
  }

  const cookieStore = await cookies()
  const raw = cookieStore.get("ucp_demo_token")?.value
  if (!raw) {
    return NextResponse.json({ error: "No agent token stored" }, { status: 401 })
  }
  const { token } = JSON.parse(raw) as { token: string }

  if (action === "orders") {
    const res = await fetch(`${UCP_SERVER_URL}/api/ucp/orders`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
    return NextResponse.json({ data: await res.json().catch(() => null) }, { status: res.status })
  }

  if (action === "checkout") {
    const res = await fetch(`${UCP_SERVER_URL}/api/ucp/checkout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload ?? {}),
      cache: "no-store",
    })
    return NextResponse.json({ data: await res.json().catch(() => null) }, { status: res.status })
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 })
}

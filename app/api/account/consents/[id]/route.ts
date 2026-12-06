import { NextResponse } from "next/server"
import { auth0 } from "@/lib/auth0"
import { listConsents, MyAccountApiError } from "@/lib/auth0-myaccount"

export const dynamic = "force-dynamic"

export async function GET() {
  const session = await auth0.getSession()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  try {
    const data = await listConsents()
    return NextResponse.json({ data })
  } catch (err) {
    const status = err instanceof MyAccountApiError && err.status ? err.status : 500
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ error: message }, { status })
  }
}

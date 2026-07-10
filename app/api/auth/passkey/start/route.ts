import { NextRequest, NextResponse } from "next/server"
import { startPasskeyRegistration } from "@/lib/auth0-passkey"

export async function POST(request: NextRequest) {
  let body: { email?: string; name?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  try {
    const result = await startPasskeyRegistration({ email: body.email, name: body.name })
    return NextResponse.json({ data: result })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to start passkey registration"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

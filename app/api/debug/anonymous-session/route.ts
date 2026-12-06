import { NextRequest, NextResponse } from "next/server"
import { hkdf } from "@panva/hkdf"
import * as jose from "jose"

const SHOW_DEBUG_WIDGETS = process.env.NEXT_PUBLIC_SHOW_DEBUG_WIDGETS !== "false"

export async function GET(request: NextRequest) {
  if (!SHOW_DEBUG_WIDGETS) {
    return NextResponse.json({ error: "Debug widgets are disabled" }, { status: 404 })
  }

  const cookieValue = request.cookies.get("auth0_anon")?.value
  if (!cookieValue) {
    return NextResponse.json({ session: null })
  }

  try {
    const secret = process.env.AUTH0_SECRET || "a-long-secret-value-for-development-only"
    const key = await hkdf("sha256", secret, "", "JWE CEK", 32)
    const { payload } = await jose.jwtDecrypt(cookieValue, key, { clockTolerance: 15 })
    const { session_token: _st, ...safe } = payload as Record<string, unknown>
    return NextResponse.json({ session: safe })
  } catch {
    return NextResponse.json({ session: null, error: "Failed to decrypt cookie" })
  }
}

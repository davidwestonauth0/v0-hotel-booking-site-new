import { NextRequest, NextResponse } from "next/server"
import { auth0 } from "@/lib/auth0"
import { getConsent, MyAccountApiError } from "@/lib/auth0-myaccount"

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth0.getSession()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const { id } = await context.params
  try {
    const data = await getConsent(id)
    return NextResponse.json({ data })
  } catch (err) {
    const status = err instanceof MyAccountApiError && err.status ? err.status : 500
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ error: message }, { status })
  }
}

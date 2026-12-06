import { NextRequest, NextResponse } from "next/server"
import { auth0 } from "@/lib/auth0"
import {
  getProfile,
  updateProfile,
  MyAccountApiError,
  type UpdateProfileInput,
} from "@/lib/auth0-myaccount"

export const dynamic = "force-dynamic"

async function requireSession() {
  const session = await auth0.getSession()
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  }
  return { session }
}

export async function GET() {
  const { error } = await requireSession()
  if (error) return error
  try {
    const data = await getProfile()
    return NextResponse.json({ data })
  } catch (err) {
    const status = err instanceof MyAccountApiError && err.status ? err.status : 500
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PATCH(request: NextRequest) {
  const { error } = await requireSession()
  if (error) return error

  let body: UpdateProfileInput
  try {
    body = (await request.json()) as UpdateProfileInput
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  try {
    const data = await updateProfile(body)
    return NextResponse.json({ data })
  } catch (err) {
    const status = err instanceof MyAccountApiError && err.status ? err.status : 500
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ error: message }, { status })
  }
}

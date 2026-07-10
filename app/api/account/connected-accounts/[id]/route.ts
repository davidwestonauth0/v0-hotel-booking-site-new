import { NextResponse } from "next/server"
import { auth0 } from "@/lib/auth0"
import { deleteConnectedAccount, MyAccountApiError } from "@/lib/auth0-myaccount"

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  if (!auth0) {
    return NextResponse.json({ error: "Auth0 not configured" }, { status: 503 })
  }
  const session = await auth0.getSession()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    await deleteConnectedAccount(params.id)
    return new NextResponse(null, { status: 204 })
  } catch (err) {
    const status = err instanceof MyAccountApiError && err.status ? err.status : 500
    const message = err instanceof Error ? err.message : "Unknown error"
    return NextResponse.json({ error: message }, { status })
  }
}

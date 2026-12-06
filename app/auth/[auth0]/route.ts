import { NextResponse, type NextRequest } from "next/server"
import { auth0 } from "@/lib/auth0"

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  if (
    request.nextUrl.pathname === "/auth/callback" &&
    request.nextUrl.searchParams.has("error")
  ) {
    const errorUrl = new URL("/error", request.nextUrl.origin)
    request.nextUrl.searchParams.forEach((value, key) => {
      if (key === "state") return
      errorUrl.searchParams.set(key, value)
    })
    return NextResponse.redirect(errorUrl)
  }

  return auth0.middleware(request)
}

export async function POST(request: NextRequest) {
  return auth0.middleware(request)
}

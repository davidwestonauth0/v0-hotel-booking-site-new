import { NextResponse } from "next/server"
import {
  AUTH0_DOMAIN,
  UCP_RESOURCE_URL,
  UCP_SUPPORTED_SCOPES,
  ucpCorsHeaders,
} from "@/lib/ucp/config"

export async function GET() {
  return NextResponse.json(
    {
      resource: UCP_RESOURCE_URL,
      authorization_servers: [`https://${AUTH0_DOMAIN}`],
      scopes_supported: [...UCP_SUPPORTED_SCOPES],
      bearer_methods_supported: ["header"],
    },
    { headers: ucpCorsHeaders },
  )
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: ucpCorsHeaders })
}

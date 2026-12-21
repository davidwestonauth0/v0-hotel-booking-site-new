import { AUTH0_DOMAIN } from "@/lib/mcp/config"

export { AUTH0_DOMAIN }

export const UCP_AUDIENCE = process.env.UCP_AUDIENCE || ""

export const UCP_SERVER_URL = (
  process.env.UCP_SERVER_URL ||
  process.env.APP_BASE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
).replace(/\/+$/, "")

export const UCP_RESOURCE_URL = `${UCP_SERVER_URL}/api/ucp`
export const UCP_METADATA_URL = `${UCP_SERVER_URL}/.well-known/oauth-protected-resource/ucp`

export const UCP_SUPPORTED_SCOPES = [
  "dev.ucp.shopping.order:read",
  "dev.ucp.shopping.checkout:manage",
] as const

export const ucpCorsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Content-Type": "application/json",
}

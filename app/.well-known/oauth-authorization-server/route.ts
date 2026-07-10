import { discoverAuthorizationServerMetadata } from "@modelcontextprotocol/sdk/client/auth.js"

import { AUTH0_DOMAIN, MCP_SUPPORTED_SCOPES, corsHeaders } from "@/lib/mcp/config"

// Backwards compatibility: some MCP clients (and MCP Inspector) look up the
// authorization server metadata directly at this path. Proxy Auth0's
// metadata, overriding scopes_supported with just what this MCP server needs
// (Auth0's stock list mixes mutually-exclusive scopes some clients request
// wholesale, which Auth0 then rejects).
export async function GET() {
  try {
    const metadata = await discoverAuthorizationServerMetadata(`https://${AUTH0_DOMAIN}`)
    const scopedMetadata = {
      ...metadata,
      scopes_supported: [...MCP_SUPPORTED_SCOPES, "offline_access"],
    }
    return new Response(JSON.stringify(scopedMetadata), {
      headers: { ...corsHeaders, "Cache-Control": "public, max-age=3600" },
    })
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: "discovery_failed",
        message: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 502, headers: corsHeaders },
    )
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: corsHeaders })
}

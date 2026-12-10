import type { PoppyConfig } from "@auth0/nextjs-auth0/types"
import { AUTH0_DOMAIN, MCP_AUDIENCE, MCP_SUPPORTED_SCOPES } from "@/lib/mcp/config"

// The `poppy.json` discovery document (auth0 poppy config writes this on the
// tenant side; hand-authored here to match). The SDK itself only reads
// organization.domain and auth.issuer — everything else is best-effort,
// kept for `auth0 poppy doctor` and for agents that read the full document.
export const poppyConfig: PoppyConfig = {
  organization: {
    domain: "hotelzero.westondemos.co.uk",
  },
  auth: {
    issuer: `https://${AUTH0_DOMAIN}/`,
    scopes: [...MCP_SUPPORTED_SCOPES, "hotels:write"],
  },
  apis: [
    {
      audience: MCP_AUDIENCE,
      scopes: [...MCP_SUPPORTED_SCOPES, "hotels:write"],
    },
  ],
}

import type { PoppyConfig } from "@auth0/nextjs-auth0/types"
import { AUTH0_DOMAIN, MCP_AUDIENCE } from "@/lib/mcp/config"

const BOOKINGS_AUDIENCE = process.env.BOOKINGS_AUDIENCE || ""

function getStorefrontHost(): string {
  const raw = process.env.APP_BASE_URL || ""
  try {
    const host = new URL(raw).host
    if (host && !host.startsWith("localhost") && !host.startsWith("127.0.0.1")) {
      return host
    }
  } catch {
    // ignore invalid URL
  }
  return "hotelzero.westondemos.co.uk"
}

export const poppyConfig: PoppyConfig = {
  organization: {
    domain: getStorefrontHost(),
  },
  auth: {
    issuer: `https://${AUTH0_DOMAIN}/`,
    scopes: {
      "hotels:read": "View hotel reservations and availability",
      "hotels:write": "Create hotel bookings on your behalf",
      "poppy:browser-sign-in": "Sign into StayUK in a browser session on your behalf",
    },
  },
  apis: [
    ...(BOOKINGS_AUDIENCE
      ? [
          {
            audience: BOOKINGS_AUDIENCE,
            scopes: ["hotels:read", "hotels:write", "poppy:browser-sign-in"],
          },
        ]
      : []),
    ...(MCP_AUDIENCE && MCP_AUDIENCE !== BOOKINGS_AUDIENCE
      ? [
          {
            audience: MCP_AUDIENCE,
            scopes: ["openid", "profile", "email", "hotels:read", "hotels:write", "poppy:browser-sign-in"],
          },
        ]
      : []),
  ],
}

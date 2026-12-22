import type { PoppyConfig } from "@auth0/nextjs-auth0/types"
import { AUTH0_DOMAIN } from "@/lib/mcp/config"

const AUTH0_CLIENT_ID = process.env.AUTH0_CLIENT_ID || ""

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".local")
  )
}

function getStorefrontHost(): string {
  const appBaseUrl = process.env.APP_BASE_URL
  if (appBaseUrl) {
    try {
      const parsed = new URL(appBaseUrl)
      if (process.env.NODE_ENV !== "production" || !isLocalHostname(parsed.hostname)) {
        return parsed.host
      }
    } catch {
      // fall through to production storefront host
    }
  }
  return "hotelzero.westondemos.co.uk"
}

export const poppyConfig: PoppyConfig = {
  protocol_version: "1.0",
  organization: {
    name: "HotelZero",
    domain: getStorefrontHost(),
  },
  auth: {
    issuer: `https://${AUTH0_DOMAIN}/`,
    scopes: {
      "hotels:read": "See your HotelZero reservations and availability. Read only.",
      "hotels:write": "Create HotelZero bookings on your behalf.",
      "poppy:browser-sign-in": "Use the HotelZero website on your behalf, with the permissions you approve.",
    },
    scope_hints: {
      "hotels:read": { changes: "none", personal_data: true },
      "hotels:write": { changes: "irreversible", personal_data: true },
    },
  },
  apis: [],
  web: {
    browser_session_endpoint: `https://${AUTH0_DOMAIN}/poppy/${AUTH0_CLIENT_ID}/browser-session`,
    unscoped: false,
  },
}

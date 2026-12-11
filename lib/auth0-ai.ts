import "server-only"
import { Auth0AI, getAccessTokenFromTokenVault } from "@auth0/ai-vercel"
import type { AuthorizationDetails } from "@auth0/ai"
import { AccessDeniedInterrupt, AsyncAuthorizationInterrupt } from "@auth0/ai/interrupts"
import { AccessTokenForConnectionError } from "@auth0/nextjs-auth0/errors"
import type { TokenResponse } from "@auth0/ai"

import { auth0, getDomain, BOOKINGS_AUDIENCE } from "@/lib/auth0"
import { getAgentRequestContext } from "@/lib/agent/request-context"

async function getGoogleConnectionToken(): Promise<TokenResponse | undefined> {
  if (!auth0) return undefined
  try {
    const result = await auth0.getAccessTokenForConnection({ connection: "google-oauth2" })
    const expiresIn = result.expiresAt ? Math.max(0, result.expiresAt - Math.floor(Date.now() / 1000)) : 3600
    return {
      access_token: result.token,
      scope: "openid https://www.googleapis.com/auth/calendar.events",
      expires_in: expiresIn,
      id_token: "",
    } satisfies TokenResponse
  } catch (err) {
    if (err instanceof AccessTokenForConnectionError) {
      // No linked Google account, missing refresh token, or exchange failed.
      // Returning undefined makes the SDK throw a TokenVaultInterrupt so the
      // UI can render the "Connect Google Calendar" widget.
      return undefined
    }
    throw err
  }
}

const auth0AI = new Auth0AI()

export const withCalendar = auth0AI.withTokenVault({
  connection: "google-oauth2",
  // Only real Google scopes: Connected Accounts forwards this list straight
  // to Google's consent screen, which rejects offline_access (an Auth0/OIDC
  // scope) as invalid_scope and loops the connect prompt. Token Vault asks
  // the upstream connection for a refresh token on its own.
  scopes: ["openid", "https://www.googleapis.com/auth/calendar.events"],
  accessToken: getGoogleConnectionToken,
})

export const getGoogleAccessToken = async () => getAccessTokenFromTokenVault()

// CIBA (createBookingHighValueAuthorizer, below) is authorized separately,
// as "Hotel Zero Agent" rather than the guest's own "Hotel Zero" web
// client — see the comment above createBookingHighValueAuthorizer for why
// that distinction matters. Calendar/Token Vault linking above keeps using
// the guest's own client (auth0AI's implicit AUTH0_CLIENT_ID default).
function getAgentClientCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.AUTH0_AGENT_CLIENT_ID ?? ""
  const clientSecret = process.env.AUTH0_AGENT_CLIENT_SECRET ?? ""
  if (!clientId || !clientSecret) {
    throw new Error(
      "AUTH0_AGENT_CLIENT_ID and AUTH0_AGENT_CLIENT_SECRET must be set — CIBA booking " +
        "approval authorizes as \"Hotel Zero Agent\", not the guest's own web client.",
    )
  }
  return { clientId, clientSecret }
}

const agentAuth0AI = new Auth0AI({
  auth0: { domain: getDomain(), ...getAgentClientCredentials() },
})

/**
 * Gates a Vercel AI tool behind CIBA async authorization. Auth0 emails the
 * account holder with an approve/deny link; the agent is interrupted until
 * they respond.
 *
 * `requestedExpiry > 300` routes the notification through the email channel
 * instead of Guardian mobile push.
 *
 * The tool must include `estimated_total` and basic booking fields in its
 * input schema so the wrapper can build a binding message and RAR
 * authorization details for the approval email.
 *
 * The `authorization_details` type "purchase_order" must be registered as
 * an allowed RAR type on the Auth0 tenant (Dashboard → APIs → Bookings API →
 * Authorization Details Types) — same type name Maison already uses on its
 * own tenant.
 *
 * Built ONCE at module load, not per-request/per-user — see the matching
 * comment on Maison's createOrderHighValueAuthorizer (lib/auth0-ai.ts there)
 * for why a factory-function-per-request causes every CIBA poll to mint a
 * brand new request instead of checking the one already in flight.
 */
interface BookingToolInput {
  estimated_total?: number
  hotel_id?: string
  check_in?: string
  check_out?: string
  guests?: number
}

export const createBookingHighValueAuthorizer = agentAuth0AI.withAsyncAuthorization({
  userID: () => {
    const userSub = getAgentRequestContext()?.userSub
    if (!userSub) {
      throw new Error(
        "No userSub in agent request context — runWithAgentRequestContext must wrap this call",
      )
    }
    return userSub
  },
  bindingMessage: (toolInput: BookingToolInput) => {
    const total = Number(toolInput?.estimated_total ?? 0)
    return `Approve: GBP ${total.toFixed(2)}`
  },
  authorizationDetails: (toolInput: BookingToolInput): AuthorizationDetails[] => {
    const total = Number(toolInput?.estimated_total ?? 0)
    return [
      {
        type: "purchase_order",
        amount: { value: total, currency: "GBP" },
        merchant: "Hotel Zero",
        ...(toolInput?.check_in && toolInput?.check_out
          ? { recipient: `${toolInput.check_in} to ${toolInput.check_out}` }
          : {}),
      },
    ]
  },
  audience: BOOKINGS_AUDIENCE || undefined,
  // hotels:read/write so the CIBA-issued token itself can call the Bookings
  // API directly (via getAsyncAuthorizationCredentials()) once approved,
  // instead of discarding it and reusing an unrelated MCP-bridge token.
  scopes: ["openid", "hotels:read", "hotels:write"],
  requestedExpiry: 3600,
  // Interrupt mode (the default — no onAuthorizationRequest override): see
  // Maison's matching comment for the full rationale and the known
  // @auth0/ai-vercel repeat-interrupt bug on resume from the 2nd poll
  // onward. Hotel Zero's route.ts still uses the SDK's own withInterruptions
  // helper rather than Maison's manual resumeInterruptedTool workaround —
  // if that bug bites here too, it surfaces the same way Maison's comment
  // describes, not as a new regression.
  onUnauthorized: async (err: Error | AsyncAuthorizationInterrupt) => {
    if (err instanceof AccessDeniedInterrupt) {
      console.log("[book_hotel_high_value] booking approval denied by user:", err.message)
      return {
        success: false,
        denied: true,
        message: "The account holder declined to approve this booking.",
      }
    }
    console.error("[book_hotel_high_value] authorization did not succeed:", err)
    return {
      success: false,
      error: err.message || "Booking approval failed",
      message: `Could not complete the approval: ${err.message || "unknown error"}. Please try again or contact support.`,
    }
  },
})

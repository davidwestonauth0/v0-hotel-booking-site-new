import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import {
  completePasskeyRegistration,
  PasskeyVerificationRetryableError,
  PasskeyMfaRequiredError,
  type PasskeyVerificationIdentifier,
} from "@/lib/auth0-passkey"
import { syncGuestProfileToAuth0 } from "@/lib/guest-profile"
import { bridgeRefreshTokenToSessionUrl, SessionBridgeError } from "@/lib/auth0-session-bridge"

export async function POST(request: NextRequest) {
  let body: {
    auth_session?: string
    authn_response?: unknown
    return_to?: string
    verification?: Partial<Record<PasskeyVerificationIdentifier, string>>
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  if (!body.auth_session || !body.authn_response) {
    return NextResponse.json(
      { error: "auth_session and authn_response are required" },
      { status: 400 },
    )
  }

  try {
    const tokens = await completePasskeyRegistration({
      authSession: body.auth_session,
      authnResponse: body.authn_response,
      scope: "openid profile email offline_access",
      verification: body.verification,
    })

    const jar = await cookies()
    const guestSid = jar.get("guest_sid")?.value
    const claimUrl = guestSid
      ? `/api/bookings/claim-guest?sid=${guestSid}`
      : "/api/bookings/claim-guest"
    const returnTo = body.return_to ?? claimUrl

    // Write the guest's checkout details onto the new profile BEFORE the
    // session-transfer redirect so the minted token already carries them.
    if (tokens.id_token) {
      try {
        const payload = JSON.parse(
          Buffer.from(tokens.id_token.split(".")[1] ?? "", "base64url").toString("utf8"),
        ) as { sub?: string }
        if (payload.sub) await syncGuestProfileToAuth0(payload.sub)
      } catch (err) {
        console.error("[passkey/complete] failed to sync profile:", err)
      }
    }

    if (!tokens.refresh_token) {
      const params = new URLSearchParams({
        returnTo,
        ...(tokens.id_token ? { id_token_hint: tokens.id_token } : {}),
        prompt: "none",
      })
      return NextResponse.json({ redirect_url: `/api/auth/passkey/session?${params.toString()}` })
    }

    try {
      const redirect_url = await bridgeRefreshTokenToSessionUrl(tokens.refresh_token, returnTo)
      return NextResponse.json({ redirect_url })
    } catch (err) {
      if (!(err instanceof SessionBridgeError)) throw err
      const params = new URLSearchParams({ returnTo, prompt: "none" })
      if (tokens.id_token) params.set("id_token_hint", tokens.id_token)
      return NextResponse.json({ redirect_url: `/api/auth/passkey/session?${params.toString()}` })
    }
  } catch (err) {
    if (err instanceof PasskeyVerificationRetryableError) {
      return NextResponse.json(
        {
          error: err.message,
          auth_session: err.authSession,
          verification_required: err.verificationRequired,
        },
        { status: 400 },
      )
    }
    if (err instanceof PasskeyMfaRequiredError) {
      return NextResponse.json(
        { error: err.message, mfa_required: true, mfa_token: err.mfaToken },
        { status: 403 },
      )
    }
    const message = err instanceof Error ? err.message : "Failed to complete passkey registration"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

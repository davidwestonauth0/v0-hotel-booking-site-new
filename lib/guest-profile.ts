import "server-only"
import { cookies } from "next/headers"
import { updateUserAddress } from "@/lib/auth0-management"

export const GUEST_PROFILE_COOKIE = "guest_profile"

export interface GuestProfile {
  firstName: string
  lastName: string
  phone?: string
  street?: string
  city?: string
  county?: string
  postcode?: string
  country?: string
}

export async function setGuestProfileCookie(profile: GuestProfile): Promise<void> {
  const jar = await cookies()
  jar.set(GUEST_PROFILE_COOKIE, JSON.stringify(profile), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 3600,
    path: "/",
  })
}

async function readGuestProfile(): Promise<GuestProfile | null> {
  const raw = (await cookies()).get(GUEST_PROFILE_COOKIE)?.value
  if (!raw) return null
  try {
    return JSON.parse(raw) as GuestProfile
  } catch {
    return null
  }
}

/**
 * Carries the name/phone/address entered at guest checkout onto the new Auth0
 * profile. Must run BEFORE the session-transfer redirect so the token minted
 * by it already reflects the metadata (the Post-Login Action reads
 * user_metadata at issuance time). Best-effort: failures are logged only.
 */
export async function syncGuestProfileToAuth0(auth0UserId: string): Promise<void> {
  try {
    const p = await readGuestProfile()
    if (!p) return
    await updateUserAddress(auth0UserId, {
      givenName: p.firstName || undefined,
      familyName: p.lastName || undefined,
      phone: p.phone || undefined,
      street: p.street || undefined,
      city: p.city || undefined,
      county: p.county || undefined,
      postcode: p.postcode || undefined,
      country: p.country || "GB",
    })
    ;(await cookies()).delete(GUEST_PROFILE_COOKIE)
  } catch (err) {
    console.error("[guest-profile] failed to sync profile to Auth0:", err)
  }
}

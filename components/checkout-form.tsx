"use client"

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { startAuthentication } from "@simplewebauthn/browser"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { InlineEmailOtp } from "@/components/inline-email-otp"
import { AddressAutocompleteInput } from "@/components/address-autocomplete-input"
import { submitBooking, submitGuestBooking, saveGuestProfile } from "@/app/checkout/actions"

interface CheckoutFormProps {
  bookingDetails: {
    hotelId: string
    hotelName: string
    roomId: string
    roomType: string
    price: number
    checkIn: string
    checkOut: string
    guests: string
  }
  user: any
}

function parseInitialAddress(user: any) {
  // Flat custom claims emitted by the tenant Action (street/city/county/postcode)
  // take part alongside the OIDC `address` claim and the legacy `home_address`.
  let raw: any = user?.address ?? user?.home_address
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = { street_address: raw }
    }
  }
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const pick = (...vals: unknown[]) => String(vals.find((v) => typeof v === "string" && v) ?? "")
  return {
    addressLine1: pick(obj.street_address, obj.street, obj.address_line1, user?.street),
    addressLine2: pick(obj.address_line2),
    city: pick(obj.locality, obj.city, obj.town, user?.city),
    county: pick(obj.region, obj.state, obj.county, user?.county),
    postcode: pick(obj.postal_code, obj.postcode, user?.postcode),
  }
}

export function CheckoutForm({ bookingDetails, user }: CheckoutFormProps) {
  const router = useRouter()
  const isLoggedIn = Boolean(user)
  const hasStartedPasskeyLoginRef = useRef(false)

  const initialAddr = parseInitialAddress(user)
  const [formData, setFormData] = useState({
    firstName: user?.given_name || "",
    lastName: user?.family_name || "",
    email: user?.email || "",
    phone: user?.phone || user?.phone_number || "",
    addressLine1: initialAddr.addressLine1,
    addressLine2: initialAddr.addressLine2,
    city: initialAddr.city,
    county: initialAddr.county,
    postcode: initialAddr.postcode,
  })
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [isGuest] = useState(!user)

  const guestProfile = {
    firstName: formData.firstName,
    lastName: formData.lastName,
    phone: formData.phone,
    street: formData.addressLine1,
    city: formData.city,
    county: formData.county,
    postcode: formData.postcode,
    country: "GB",
  }

  // Silently check whether this browser has a discoverable passkey for this site
  // and surface it in the browser's native autofill dropdown on the Email field
  // (autoComplete="username webauthn"). Passive enhancement only: any failure
  // or dismissal is swallowed and the guest form remains fully usable.
  useEffect(() => {
    if (isLoggedIn) return
    if (typeof window === "undefined") return

    // Guard against React Strict Mode's dev double-invoke starting two
    // overlapping conditional-mediation requests.
    if (hasStartedPasskeyLoginRef.current) return
    hasStartedPasskeyLoginRef.current = true

    const pkCredential = window.PublicKeyCredential as unknown as {
      isConditionalMediationAvailable?: () => Promise<boolean>
    }
    if (typeof pkCredential?.isConditionalMediationAvailable !== "function") return
    const checkConditionalMediationAvailable = pkCredential.isConditionalMediationAvailable

    let isMounted = true

    async function attemptPasskeyLogin() {
      try {
        const available = await checkConditionalMediationAvailable()
        if (!available || !isMounted) return

        const startRes = await fetch("/api/auth/passkey/login/start", { method: "POST" })
        const startBody = (await startRes.json()) as {
          data?: { auth_session: string; authn_params_public_key: unknown }
          error?: string
        }
        if (!startRes.ok || !startBody.data || !isMounted) return

        const credential = await startAuthentication({
          optionsJSON: startBody.data.authn_params_public_key as Parameters<
            typeof startAuthentication
          >[0]["optionsJSON"],
          useBrowserAutofill: true,
        })
        if (!isMounted) return

        const completeRes = await fetch("/api/auth/passkey/login/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            auth_session: startBody.data.auth_session,
            authn_response: credential,
            return_to: "/checkout",
          }),
        })
        const completeBody = (await completeRes.json()) as { redirect_url?: string }
        if (!completeRes.ok || !completeBody.redirect_url || !isMounted) return

        window.location.assign(completeBody.redirect_url)
      } catch {
        // No passkey chosen, unsupported, or cancelled — nothing to do.
      }
    }

    void attemptPasskeyLogin()

    return () => {
      isMounted = false
    }
  }, [isLoggedIn])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const formattedAddress = [
        formData.addressLine1,
        formData.addressLine2,
        formData.city,
        formData.county,
        formData.postcode,
      ]
        .filter(Boolean)
        .join(", ")

      const input = {
        hotelId: bookingDetails.hotelId,
        roomId: bookingDetails.roomId,
        checkIn: bookingDetails.checkIn,
        checkOut: bookingDetails.checkOut,
        guests: Number(bookingDetails.guests) || 1,
        guestName: `${formData.firstName} ${formData.lastName}`.trim(),
        guestEmail: formData.email,
      }

      if (isGuest) await saveGuestProfile(guestProfile).catch(() => {})
      const result = isGuest ? await submitGuestBooking(input) : await submitBooking(input)
      if (!result.ok) {
        if ("needsLogin" in result) {
          throw new Error("Your session has expired. Please sign in again.")
        }
        throw new Error(result.error)
      }

      const bookingId = result.booking_id

      sessionStorage.setItem(
        "completedBooking",
        JSON.stringify({
          ...bookingDetails,
          ...formData,
          address: formattedAddress,
          bookingId,
          isGuest,
        }),
      )
      sessionStorage.removeItem("pendingBooking")

      if (!isGuest) {
        const returnTo = `/booking-confirmation?id=${bookingId}`
        window.location.href =
          "/auth/login?scope=confirm:booking openid profile email offline_access hotels:read hotels:write&returnTo=" +
          encodeURIComponent(returnTo)
      } else {
        router.push(`/booking-confirmation?id=${bookingId}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-foreground mb-8">Complete Your Booking</h1>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2">
          {!user && <GuestLoginPrompt initialEmail={formData.email} returnTo="/checkout" profile={guestProfile} />}

          <Card className="p-6">
            <h2 className="text-xl font-bold text-foreground mb-4">Guest Information</h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="your@email.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  disabled={!!user}
                  autoComplete="username webauthn"
                />
                {!user && <InlineEmailOtp email={formData.email} returnTo="/checkout" profile={guestProfile} />}
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="addressLine1">Address</Label>
                <AddressAutocompleteInput
                  id="addressLine1"
                  required
                  value={formData.addressLine1}
                  onChange={(value) => setFormData((prev) => ({ ...prev, addressLine1: value }))}
                  onAddressSelect={(address) => {
                    setFormData((prev) => ({
                      ...prev,
                      addressLine1: address.address_line1,
                      city: address.city || prev.city,
                      county: address.state || prev.county,
                      postcode: address.postal_code || prev.postcode,
                    }))
                  }}
                  placeholder="Start typing your UK street address…"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="addressLine2">Apartment, suite, etc. (optional)</Label>
                <Input
                  id="addressLine2"
                  value={formData.addressLine2}
                  onChange={(e) => setFormData({ ...formData, addressLine2: e.target.value })}
                />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="city">Town / City (optional)</Label>
                  <Input
                    id="city"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="county">County (optional)</Label>
                  <Input
                    id="county"
                    value={formData.county}
                    onChange={(e) => setFormData({ ...formData, county: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="postcode">Postcode</Label>
                  <Input
                    id="postcode"
                    required
                    value={formData.postcode}
                    onChange={(e) =>
                      setFormData({ ...formData, postcode: e.target.value.toUpperCase() })
                    }
                    autoComplete="postal-code"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">Country</Label>
                  <Input id="country" value="United Kingdom" disabled readOnly />
                </div>
              </div>

              {isGuest && (
                <div className="bg-secondary p-4 rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    💡 Booking as a guest? You&apos;ll have the option to create an account after
                    completing your reservation to manage your bookings.
                  </p>
                </div>
              )}

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button
                type="submit"
                size="lg"
                className="w-full font-semibold"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Booking..." : "Complete Booking"}
              </Button>
            </form>
          </Card>
        </div>

        <div>
          <Card className="p-6 sticky top-4">
            <h3 className="text-xl font-bold text-foreground mb-4">Booking Summary</h3>

            <div className="space-y-3 mb-6">
              <div>
                <div className="text-sm text-muted-foreground">Hotel</div>
                <div className="font-semibold">{bookingDetails.hotelName}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Room Type</div>
                <div className="font-semibold">{bookingDetails.roomType}</div>
              </div>
            </div>

            <div className="border-t pt-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold">£{bookingDetails.price}</span>
              </div>
              <div className="flex justify-between items-center text-lg font-bold text-primary">
                <span>Total</span>
                <span>£{bookingDetails.price}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

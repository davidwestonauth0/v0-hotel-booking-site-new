"use client"

import { useEffect, useRef } from "react"
import { Input } from "@/components/ui/input"

export interface AutocompletedAddress {
  address_line1: string
  city: string
  state: string
  postal_code: string
}

interface AddressAutocompleteInputProps {
  id?: string
  value: string
  onChange: (value: string) => void
  onAddressSelect: (address: AutocompletedAddress) => void
  placeholder?: string
  required?: boolean
}

// Loaded once and cached on the module so multiple forms never inject the script twice.
let mapsScriptPromise: Promise<void> | null = null

function loadGoogleMapsScript(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve()
  if (window.google?.maps?.places) return Promise.resolve()
  if (mapsScriptPromise) return mapsScriptPromise

  mapsScriptPromise = new Promise<void>((resolve, reject) => {
    const callbackName = "__hotelzeroGoogleMapsInit"
    ;(window as unknown as Record<string, () => void>)[callbackName] = () => {
      delete (window as unknown as Record<string, unknown>)[callbackName]
      resolve()
    }

    // Google calls this when the key is rejected (bad referrer, Places API not enabled,
    // billing off). Without it the widget just silently never shows suggestions.
    ;(window as unknown as Record<string, () => void>).gm_authFailure = () => {
      console.error(
        "[address-autocomplete] Google Maps rejected the API key — check that Places API is enabled, " +
          "billing is on, and this origin is allowed by the key's HTTP referrer restrictions.",
      )
    }

    const script = document.createElement("script")
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey,
    )}&libraries=places&callback=${callbackName}`
    script.async = true
    script.defer = true
    script.onerror = () => {
      mapsScriptPromise = null
      reject(new Error("Failed to load Google Maps Places script"))
    }
    document.head.appendChild(script)
  })

  return mapsScriptPromise
}

function component(
  components: google.maps.GeocoderAddressComponent[],
  type: string,
): string {
  return components.find((c) => c.types.includes(type))?.long_name ?? ""
}

function extractCity(components: google.maps.GeocoderAddressComponent[]): string {
  // UK addresses usually populate `postal_town`; fall back to `locality` / `sublocality_level_1`.
  return (
    component(components, "postal_town") ||
    component(components, "locality") ||
    component(components, "sublocality_level_1")
  )
}

/**
 * UK street address input enhanced with Google Maps Places Autocomplete.
 * Selecting a suggestion fills in street / city / county / postcode via
 * onAddressSelect — the caller still owns all form state.
 */
export function AddressAutocompleteInput({
  id,
  value,
  onChange,
  onAddressSelect,
  placeholder,
  required,
}: AddressAutocompleteInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null)
  const onAddressSelectRef = useRef(onAddressSelect)
  onAddressSelectRef.current = onAddressSelect

  useEffect(() => {
    // trim(): a pasted env value with a trailing space/newline would be URL-encoded
    // into the script src and rejected by Google as an invalid key.
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim().replace(/^["']|["']$/g, "")
    if (!apiKey) {
      console.warn(
        "[address-autocomplete] NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is not set — falling back to plain text input.",
      )
      return
    }
    if (!inputRef.current || autocompleteRef.current) return

    let cancelled = false
    loadGoogleMapsScript(apiKey)
      .then(() => {
        if (cancelled || !inputRef.current || autocompleteRef.current || !window.google) return
        const autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
          fields: ["address_components"],
          types: ["address"],
          componentRestrictions: { country: "gb" },
        })
        autocomplete.addListener("place_changed", () => {
          const components = autocomplete.getPlace().address_components
          if (!components) return
          const streetNumber = component(components, "street_number")
          const route = component(components, "route")
          onAddressSelectRef.current({
            address_line1: [streetNumber, route].filter(Boolean).join(" "),
            city: extractCity(components),
            state: component(components, "administrative_area_level_2"),
            postal_code: component(components, "postal_code"),
          })
        })
        autocompleteRef.current = autocomplete
      })
      .catch((err) => {
        console.error("[address-autocomplete] failed to load Google Maps:", err)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Input
      id={id}
      ref={inputRef}
      required={required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete="off"
    />
  )
}

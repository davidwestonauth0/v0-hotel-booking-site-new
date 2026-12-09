import { KioskApp } from "@/components/kiosk/kiosk-app"

// No session check, no redirect — deliberately reachable with nobody logged
// in. This route stands in for a physical lobby kiosk: the device itself has
// no identity of its own, and a guest using it hasn't authenticated yet
// either. Identity only enters the picture once the device flow started by
// KioskApp completes. middleware.ts excludes this path (and api/kiosk) from
// the Auth0 middleware for the same reason.
export default function KioskPage() {
  return <KioskApp />
}

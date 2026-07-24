/**
 * Reference only — not deployed by this app. Paste into a Post-Login Action
 * in the Auth0 Dashboard (Actions > Flows > Login) and add it to the flow.
 *
 * Requires the Anonymous Sessions beta enabled on this tenant. Reads the
 * guest's pending booking (synced from components/room-selection.tsx via
 * lib/anon-session-client.ts) out of event.anonymous_session.metadata and
 * stamps it onto the user for personalization. Anonymous session metadata is
 * untrusted/unverified input — never treat it as authoritative, and never
 * store anything sensitive there.
 *
 * @param {Event} event
 * @param {PostLoginAPI} api
 */
exports.onExecutePostLogin = async (event, api) => {
  const anonymousSession = event.anonymous_session
  if (!anonymousSession) return

  // Anonymous session metadata values are strings only — the app JSON-encodes
  // the pending booking before sending it, so it must be parsed back out here.
  const rawBooking = anonymousSession.metadata && anonymousSession.metadata.pendingBooking
  if (typeof rawBooking === "string") {
    try {
      const pendingBooking = JSON.parse(rawBooking)
      if (pendingBooking && pendingBooking.hotelId) {
        api.user.setAppMetadata("last_anonymous_booking_intent", pendingBooking)
      }
    } catch {
      // Untrusted input — ignore malformed metadata rather than failing login.
    }
  }

  api.idToken.setCustomClaim(
    "https://hotelzero.example.com/anonymous_session_id",
    anonymousSession.session_id,
  )
}

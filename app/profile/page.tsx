import { redirect } from "next/navigation"
import { Header } from "@/components/header"
import { Button } from "@/components/ui/button"
import {
  auth0,
  BOOKINGS_AUDIENCE,
  STEPUP_SCOPE,
  sessionHasScope,
  buildStepUpUrl,
} from "@/lib/auth0"
import {
  listConnections,
  listConnectedAccounts,
  listAuthenticationMethods,
  getProfile,
  listConsents,
  type ConnectedAccountsConnection,
  type ConnectedAccount,
  type AuthenticationMethod,
  type Profile,
  type Consent,
} from "@/lib/auth0-myaccount"
import { EmailVerificationCard } from "@/components/email-verification-card"
import { ProfileSection } from "@/components/profile-section"
import { SecuritySection } from "@/components/security-section"
import { ConnectedAccountsSection } from "@/components/connected-accounts-section"
import { ConsentsSection } from "@/components/consents-section"

export default async function ProfilePage() {
  const session = await auth0?.getSession()
  if (!session?.user) {
    redirect("/auth/login?returnTo=/profile")
  }

  // Skip interactive step-up on delegated/impersonated sessions (Auth0 rejects
  // interactive prompts on impersonated sessions).
  const actingAs = (session.user as { act?: { sub?: string } }).act
  const hasStepUpScope = await sessionHasScope(
    STEPUP_SCOPE,
    BOOKINGS_AUDIENCE || undefined,
  )
  if (!hasStepUpScope && !actingAs) {
    redirect(buildStepUpUrl("/profile"))
  }

  let profile: Profile | null = null
  let profileError: string | null = null
  try {
    profile = await getProfile()
  } catch (err) {
    profileError = err instanceof Error ? err.message : "Unknown error"
  }

  let authMethods: AuthenticationMethod[] = []
  let authMethodsError: string | null = null
  try {
    authMethods = await listAuthenticationMethods()
  } catch (err) {
    authMethodsError = err instanceof Error ? err.message : "Unknown error"
  }

  let connections: ConnectedAccountsConnection[] = []
  let accounts: ConnectedAccount[] = []
  let connectedAccountsError: string | null = null
  try {
    ;[connections, accounts] = await Promise.all([listConnections(), listConnectedAccounts()])
  } catch (err) {
    connectedAccountsError = err instanceof Error ? err.message : "Unknown error"
  }

  let consents: Consent[] = []
  let consentsError: string | null = null
  try {
    consents = await listConsents()
  } catch (err) {
    consentsError = err instanceof Error ? err.message : "Unknown error"
  }

  const emailVerified = profile?.email_verified ?? session.user.email_verified

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold text-foreground mb-1">My Profile</h1>
              <p className="text-muted-foreground">
                Welcome back, {session.user.name || session.user.email}
              </p>
            </div>
            <Button asChild variant="outline">
              <a href="https://login.hotelzero.westondemos.co.uk/portals/b2c-portal/pages/profile">
                Manage my account
              </a>
            </Button>
          </div>

          <div className="space-y-8">
            {session.user.email && !emailVerified && (
              <EmailVerificationCard email={session.user.email} />
            )}
            <ProfileSection profile={profile} error={profileError} />
            <SecuritySection methods={authMethods} error={authMethodsError} />
            <ConnectedAccountsSection
              connections={connections}
              accounts={accounts}
              error={connectedAccountsError}
            />
            <ConsentsSection consents={consents} error={consentsError} />
          </div>
        </div>
      </div>
    </div>
  )
}

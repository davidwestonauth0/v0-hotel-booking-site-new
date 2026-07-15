import { redirect } from "next/navigation"
import { Header } from "@/components/header"
import { Button } from "@/components/ui/button"
import { auth0 } from "@/lib/auth0"
import {
  listConnections,
  listConnectedAccounts,
  listAuthenticationMethods,
  type ConnectedAccountsConnection,
  type ConnectedAccount,
  type AuthenticationMethod,
} from "@/lib/auth0-myaccount"
import { ConnectedAccountsSection } from "@/components/connected-accounts-section"
import { SecuritySection } from "@/components/security-section"

export default async function ProfilePage() {
  const session = await auth0?.getSession()
  if (!session?.user) {
    redirect("/auth/login?returnTo=/profile")
  }

  let connections: ConnectedAccountsConnection[] = []
  let accounts: ConnectedAccount[] = []
  let connectedAccountsError: string | null = null
  try {
    ;[connections, accounts] = await Promise.all([listConnections(), listConnectedAccounts()])
  } catch (err) {
    connectedAccountsError = err instanceof Error ? err.message : "Unknown error"
  }

  let authMethods: AuthenticationMethod[] = []
  let authMethodsError: string | null = null
  try {
    authMethods = await listAuthenticationMethods()
  } catch (err) {
    authMethodsError = err instanceof Error ? err.message : "Unknown error"
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold text-foreground mb-1">My Profile</h1>
              <p className="text-muted-foreground">Welcome back, {session.user.name || session.user.email}</p>
            </div>
            {/* Plain <a> — /auth/login and /auth/logout are handled by the
                Auth0 SDK middleware and return a redirect; a Next.js <Link>
                would soft-fetch the RSC payload and swallow the redirect. */}
            <Button asChild variant="outline">
              <a href="/auth/login?prompt_profile=manage&returnTo=/profile">Manage my account</a>
            </Button>
          </div>

          <div className="space-y-8">
            <SecuritySection methods={authMethods} error={authMethodsError} />
            <ConnectedAccountsSection connections={connections} accounts={accounts} error={connectedAccountsError} />
          </div>
        </div>
      </div>
    </div>
  )
}

import Link from "next/link"
import { Header } from "@/components/header"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertTriangle } from "lucide-react"

// Auth0 error `code`s mapped to a friendly title + explanation.
// See: https://github.com/auth0/nextjs-auth0/blob/main/EXAMPLES.md#oncallback
const FRIENDLY_ERRORS: Record<string, { title: string; description: string }> = {
  access_denied: {
    title: "Access denied",
    description: "You cancelled the sign-in process, or you don't have permission to access this application.",
  },
  unauthorized_client: {
    title: "Not authorized",
    description: "This application isn't authorized to complete that request.",
  },
  invalid_request: {
    title: "Invalid sign-in request",
    description: "Your sign-in request was malformed or expired. Please try signing in again.",
  },
  server_error: {
    title: "Authentication service error",
    description: "Our sign-in provider ran into a problem. Please try again in a moment.",
  },
  temporarily_unavailable: {
    title: "Sign-in temporarily unavailable",
    description: "The sign-in service is temporarily unavailable. Please try again shortly.",
  },
  missing_state: {
    title: "Sign-in session expired",
    description: "Your sign-in session expired or was invalid. Please try signing in again.",
  },
  invalid_state: {
    title: "Sign-in session expired",
    description: "Your sign-in session expired or was invalid. Please try signing in again.",
  },
}

const DEFAULT_ERROR = {
  title: "We couldn't sign you in",
  description: "Something went wrong while signing you in. Please try again.",
}

export default async function ErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; error_description?: string }>
}) {
  const { error, error_description } = await searchParams

  const friendly = (error && FRIENDLY_ERRORS[error]) || DEFAULT_ERROR

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto flex items-center justify-center px-4 py-16">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="mb-2 flex w-12 h-12 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="w-6 h-6 text-destructive" />
            </div>
            <CardTitle className="text-xl">{friendly.title}</CardTitle>
            <CardDescription>{friendly.description}</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {error_description && (
              <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground break-words">
                {error_description}
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1">
                <Link href="/auth/login">Try signing in again</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link href="/">Back to home</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

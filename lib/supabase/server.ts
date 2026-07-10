import "server-only"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

/**
 * Don't put this client in a global variable — always create a new one
 * within each function that needs it.
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // Called from a Server Component; safe to ignore since we don't
            // rely on Supabase auth sessions (Auth0 handles user identity).
          }
        },
      },
    },
  )
}

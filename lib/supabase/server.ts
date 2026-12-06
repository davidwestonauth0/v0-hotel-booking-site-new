import "server-only"
import { createServiceRoleClient } from "@/lib/supabase/service-role"

/**
 * Server-only Supabase client backed by SUPABASE_SERVICE_ROLE_KEY.
 * Auth0 handles user identity and authorization in our API routes / Server Components,
 * so server-side DB access bypasses RLS instead of using the public anon key.
 */
export async function createClient() {
  return createServiceRoleClient()
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  env: {
    // Not secret (a resource identifier, not a credential) — exposed under
    // its existing server-side name so lib/anon-session-client.ts can send
    // it as the audience on /anonymous/token without a NEXT_PUBLIC_ variant.
    BOOKINGS_AUDIENCE: process.env.BOOKINGS_AUDIENCE || "",
  },
}

export default nextConfig

import { Header } from "@/components/header"
import { UcpDemoClient } from "@/components/ucp/ucp-demo-client"

export default async function UcpDemoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <UcpDemoClient
        googleClientId={process.env.NEXT_PUBLIC_UCP_DEMO_GOOGLE_CLIENT_ID || ""}
        initialError={params?.error}
      />
    </div>
  )
}

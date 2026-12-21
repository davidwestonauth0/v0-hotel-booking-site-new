import { Header } from "@/components/header"
import { UcpDemoClient } from "@/components/ucp/ucp-demo-client"

export default function UcpDemoPage({
  searchParams,
}: {
  searchParams?: { error?: string }
}) {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <UcpDemoClient
        googleClientId={process.env.NEXT_PUBLIC_UCP_DEMO_GOOGLE_CLIENT_ID || ""}
        initialError={searchParams?.error}
      />
    </div>
  )
}

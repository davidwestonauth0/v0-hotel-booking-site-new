import Link from "next/link"
import { Button } from "@/components/ui/button"

export function CallToAction() {
  return (
    <section className="bg-primary py-16">
      <div className="container mx-auto px-4 text-center">
        <h2 className="text-3xl md:text-4xl font-bold text-primary-foreground mb-4 text-balance">Ready to Book?</h2>
        <p className="text-lg text-primary-foreground/90 mb-8 max-w-2xl mx-auto text-pretty">
          Create an account to access exclusive deals and manage your bookings
        </p>
        <Link href="/auth/login?screen_hint=signup&connection=email">
          <Button size="lg" variant="secondary" className="font-semibold">
            Sign Up to Get Started
          </Button>
        </Link>
      </div>
    </section>
  )
}

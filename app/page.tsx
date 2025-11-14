import { Header } from "@/components/header"
import { SearchBar } from "@/components/search-bar"
import { FeaturedHotels } from "@/components/featured-hotels"
import { CallToAction } from "@/components/call-to-action"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main>
        {/* Hero Section */}
        <section className="relative bg-primary py-16 md:py-24">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-primary-foreground mb-4 text-balance">
                Find Your Perfect Stay
              </h1>
              <p className="text-lg md:text-xl text-primary-foreground/90 mb-8 text-pretty">
                Explore our collection of quality hotels across the UK
              </p>

              <SearchBar />
            </div>
          </div>
        </section>

        {/* Featured Hotels */}
        <FeaturedHotels />

        {/* CTA Section */}
        <CallToAction />
      </main>

      <footer className="bg-muted py-8 mt-16">
        <div className="container mx-auto px-4 text-center text-muted-foreground">
          <p>&copy; 2025 HotelZero. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}

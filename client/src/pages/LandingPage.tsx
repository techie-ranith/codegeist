import { Navbar } from '../components/Navbar'
import { Hero } from '../components/Hero'
import { IntelligenceMap } from '../components/IntelligenceMap/IntelligenceMap'
import { BusinessImpact } from '../components/BusinessImpact'
import { ImpactSimulator } from '../components/ImpactSimulator'
import { Architecture } from '../components/Architecture'
import { FinalCTA } from '../components/FinalCTA'

export function LandingPage() {
  return (
    <div id="top" className="relative min-h-screen bg-navy-950 text-white">
      <div className="pointer-events-none fixed inset-0 ambient-glow" aria-hidden />
      <div className="pointer-events-none fixed inset-0 grid-bg opacity-50" aria-hidden />

      <div className="relative z-10">
        <Navbar />
        <main>
          <Hero />
          <IntelligenceMap />
          <BusinessImpact />
          <ImpactSimulator />
          <Architecture />
          <FinalCTA />
        </main>
      </div>
    </div>
  )
}

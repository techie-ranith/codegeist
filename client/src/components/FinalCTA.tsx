import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

export function FinalCTA() {
  const reduced = usePrefersReducedMotion()

  return (
    <section className="relative px-5 py-28 sm:px-8">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute bottom-0 left-1/2 h-64 w-[min(900px,90%)] -translate-x-1/2 rounded-full bg-emerald/15 blur-[100px]" />
      </div>

      <motion.div
        initial={reduced ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="relative mx-auto max-w-3xl text-center"
      >
        <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl md:text-5xl">
          Turn organizational complexity into{' '}
          <span className="text-gradient-emerald">business intelligence.</span>
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-muted">
          Discover what your organization can achieve when every decision,
          dependency, and outcome is connected.
        </p>
        <Link
          to="/dashboard"
          className="mt-10 inline-flex items-center gap-2 rounded-full bg-emerald px-7 py-3.5 text-sm font-semibold text-navy-950 shadow-[0_0_36px_rgba(34,197,94,0.4)] transition hover:bg-neon"
        >
          Explore ImpactMesh Demo
          <ArrowRight size={16} />
        </Link>
      </motion.div>

      <footer className="relative mx-auto mt-24 flex max-w-7xl flex-col items-center justify-between gap-4 border-t border-white/5 pt-8 text-xs text-muted sm:flex-row">
        <p>© {new Date().getFullYear()} ImpactMesh. Demo experience.</p>
        <p className="font-mono tracking-wide">See · Predict · Drive</p>
      </footer>
    </section>
  )
}

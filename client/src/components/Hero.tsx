import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Play, Sparkles } from 'lucide-react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

export function Hero() {
  const reduced = usePrefersReducedMotion()
  const fade = (delay = 0) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
        }

  return (
    <section
      id="platform"
      className="relative flex min-h-[88vh] flex-col items-center justify-center px-5 pb-16 pt-28 text-center sm:px-8"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute left-1/2 top-24 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-emerald/15 blur-[120px]" />
        <div className="absolute bottom-0 left-1/4 h-48 w-48 rounded-full bg-neon/10 blur-[80px]" />
      </div>

      <motion.div {...fade(0)} className="relative mb-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald/25 bg-emerald/10 px-3.5 py-1.5 text-[11px] font-medium tracking-[0.14em] text-neon uppercase">
          <Sparkles size={12} className="text-neon" />
          AI-Powered Enterprise Intelligence
        </span>
      </motion.div>

      <motion.h1
        {...fade(0.1)}
        className="relative max-w-4xl text-4xl leading-[1.08] font-semibold tracking-tight text-white sm:text-5xl md:text-6xl lg:text-7xl"
      >
        Your organization.
        <br />
        One <span className="text-gradient-emerald">connected intelligence.</span>
      </motion.h1>

      <motion.p
        {...fade(0.2)}
        className="relative mt-6 max-w-2xl text-base leading-relaxed text-muted sm:text-lg"
      >
        Connect business strategy, decisions, projects, and execution to uncover
        hidden risks and unlock measurable business impact.
      </motion.p>

      <motion.div
        {...fade(0.3)}
        className="relative mt-10 flex flex-col items-center gap-3 sm:flex-row sm:gap-4"
      >
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center rounded-full bg-emerald px-6 py-3.5 text-sm font-semibold text-navy-950 shadow-[0_0_32px_rgba(34,197,94,0.4)] transition hover:bg-neon hover:shadow-[0_0_40px_rgba(57,255,136,0.45)]"
        >
          Explore Intelligence Map
        </Link>
        <a
          href="#intelligence"
          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/12 bg-white/5 px-6 py-3.5 text-sm font-medium text-white transition hover:border-emerald/40 hover:bg-white/8"
        >
          <Play size={15} className="text-neon" fill="currentColor" />
          Watch Demo
        </a>
      </motion.div>

      <motion.p
        {...fade(0.45)}
        className="relative mt-14 max-w-xl text-sm text-muted/80"
      >
        See the connections. Predict the impact. Drive the outcome.
      </motion.p>
    </section>
  )
}

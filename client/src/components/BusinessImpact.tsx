import { motion } from 'motion/react'
import { Network, GitBranch, TrendingUp, type LucideIcon } from 'lucide-react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

type Card = {
  title: string
  description: string
  icon: LucideIcon
}

const CARDS: Card[] = [
  {
    title: 'Dependency Intelligence',
    description:
      'Discover hidden relationships between teams, decisions, and projects.',
    icon: Network,
  },
  {
    title: 'Decision Execution',
    description:
      'Track whether strategic decisions are translated into real execution.',
    icon: GitBranch,
  },
  {
    title: 'Financial Impact',
    description: 'Understand how delays and risks affect business value.',
    icon: TrendingUp,
  },
]

export function BusinessImpact() {
  const reduced = usePrefersReducedMotion()

  return (
    <section id="impact" className="relative px-5 py-24 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <p className="mb-3 text-xs font-medium tracking-[0.16em] text-emerald uppercase">
            Business Impact
          </p>
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            From organizational complexity to{' '}
            <span className="text-gradient-emerald">measurable outcomes</span>
          </h2>
          <p className="mt-4 text-muted">
            ImpactMesh transforms disconnected enterprise work into a living
            intelligence network — revealing the business consequences of
            decisions before they become costly failures.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {CARDS.map((card, i) => {
            const Icon = card.icon
            return (
              <motion.article
                key={card.title}
                initial={reduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: reduced ? 0 : i * 0.1, duration: 0.5 }}
                whileHover={reduced ? undefined : { y: -4 }}
                className="group glass relative overflow-hidden rounded-2xl p-7 transition-shadow hover:shadow-[0_0_40px_rgba(34,197,94,0.12)]"
              >
                <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald/10 blur-2xl transition group-hover:bg-emerald/20" />
                <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-emerald/25 bg-emerald/10 text-neon transition group-hover:border-neon/40 group-hover:shadow-[0_0_20px_rgba(57,255,136,0.25)]">
                  <Icon size={22} strokeWidth={1.75} />
                </div>
                <h3 className="text-lg font-semibold text-white">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {card.description}
                </p>
              </motion.article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

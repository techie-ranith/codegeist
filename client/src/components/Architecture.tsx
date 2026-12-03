import { motion } from 'motion/react'
import {
  Layers,
  Link2,
  Radar,
  Workflow,
} from 'lucide-react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

const LAYERS = [
  {
    title: 'Strategy Layer',
    detail: 'Goals, bets, and executive decisions enter the mesh as first-class nodes.',
    icon: Layers,
  },
  {
    title: 'Execution Graph',
    detail: 'Projects, teams, and work items are linked with live dependency edges.',
    icon: Workflow,
  },
  {
    title: 'Intelligence Core',
    detail: 'AI continuously scores risk, stall, and blast-radius across the graph.',
    icon: Radar,
  },
  {
    title: 'Outcome Bridge',
    detail: 'Revenue, cost, and OKR impact are projected from every critical path.',
    icon: Link2,
  },
]

export function Architecture() {
  const reduced = usePrefersReducedMotion()

  return (
    <section id="architecture" className="relative px-5 py-20 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-12 max-w-2xl">
          <p className="mb-3 text-xs font-medium tracking-[0.16em] text-emerald uppercase">
            Architecture
          </p>
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            How ImpactMesh connects the enterprise
          </h2>
        </div>

        <div className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LAYERS.map((layer, i) => {
            const Icon = layer.icon
            return (
              <motion.div
                key={layer.title}
                initial={reduced ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: reduced ? 0 : i * 0.08, duration: 0.45 }}
                className="glass relative rounded-2xl p-5"
              >
                {!reduced && i < LAYERS.length - 1 && (
                  <div
                    className="pointer-events-none absolute top-1/2 -right-2 z-10 hidden h-px w-4 bg-gradient-to-r from-emerald/60 to-transparent lg:block"
                    aria-hidden
                  />
                )}
                <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-emerald/25 bg-emerald/10 text-neon">
                  <Icon size={18} strokeWidth={1.75} />
                </div>
                <p className="mb-1 font-mono text-[10px] text-emerald">
                  0{i + 1}
                </p>
                <h3 className="text-sm font-semibold text-white">{layer.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {layer.detail}
                </p>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

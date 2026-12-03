import { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { AlertTriangle, DollarSign, FolderKanban, Target } from 'lucide-react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

const REVENUE_PER_DAY = 40_000
const COST_PER_DAY = 12_000

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

export function ImpactSimulator() {
  const [days, setDays] = useState(30)
  const reduced = usePrefersReducedMotion()

  const metrics = useMemo(() => {
    const projectsAffected = days >= 15 ? 4 : days >= 7 ? 2 : days > 0 ? 1 : 0
    const objectivesAtRisk = days >= 30 ? 2 : days >= 20 ? 1 : 0
    return {
      projectsAffected,
      revenueExposure: days * REVENUE_PER_DAY,
      costExposure: days * COST_PER_DAY,
      objectivesAtRisk,
    }
  }, [days])

  const progress = (days / 60) * 100

  const cards = [
    {
      label: 'Projects affected',
      value: String(metrics.projectsAffected),
      icon: FolderKanban,
      accent: 'text-neon',
    },
    {
      label: 'Revenue exposure',
      value: formatCurrency(metrics.revenueExposure),
      icon: DollarSign,
      accent: 'text-emerald',
    },
    {
      label: 'Cost exposure',
      value: formatCurrency(metrics.costExposure),
      icon: AlertTriangle,
      accent: 'text-amber-400',
    },
    {
      label: 'Strategic objectives at risk',
      value: String(metrics.objectivesAtRisk),
      icon: Target,
      accent: 'text-rose-400',
    },
  ]

  return (
    <section id="simulator" className="relative px-5 py-24 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 text-center">
          <p className="mb-3 text-xs font-medium tracking-[0.16em] text-emerald uppercase">
            Impact Simulator
          </p>
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            What happens if a critical project is delayed?
          </h2>
          <p className="mt-3 text-sm text-muted">
            Adjust the delay and watch cascading business consequences unfold.
          </p>
        </div>

        <div className="glass-strong relative overflow-hidden rounded-3xl p-6 sm:p-10">
          <div className="pointer-events-none absolute inset-0 ambient-glow opacity-60" />

          <div className="relative mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <label
                htmlFor="delay-slider"
                className="text-sm font-medium text-white"
              >
                Project delay
              </label>
              <p className="mt-1 text-xs text-muted">Drag to simulate 0–60 days</p>
            </div>
            <div className="rounded-full border border-emerald/30 bg-emerald/10 px-4 py-1.5 font-mono text-2xl font-semibold text-neon tabular-nums">
              {days}
              <span className="ml-1.5 text-sm font-medium text-emerald">days</span>
            </div>
          </div>

          <input
            id="delay-slider"
            type="range"
            min={0}
            max={60}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="slider-emerald relative mb-10 w-full"
            style={{ ['--progress' as string]: `${progress}%` }}
            aria-valuemin={0}
            aria-valuemax={60}
            aria-valuenow={days}
            aria-label="Delay in days"
          />

          <div className="relative mb-6 grid gap-4 sm:grid-cols-2">
            {cards.map((card) => {
              const Icon = card.icon
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-white/8 bg-navy-950/50 p-5"
                >
                  <div className="mb-3 flex items-center gap-2 text-muted">
                    <Icon size={16} className={card.accent} />
                    <span className="text-xs tracking-wide uppercase">
                      {card.label}
                    </span>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={card.value}
                      initial={reduced ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl"
                    >
                      {card.value}
                    </motion.p>
                  </AnimatePresence>
                </div>
              )
            })}
          </div>

          <p className="relative rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-center text-[11px] font-medium tracking-[0.12em] text-amber-200/80 uppercase">
            Simulated Business Impact — Demo Data
          </p>
        </div>
      </div>
    </section>
  )
}

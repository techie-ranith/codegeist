import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { OrgMapWorkspace } from './OrgMapWorkspace'

export function IntelligenceMap() {
  return (
    <section id="intelligence" className="relative scroll-mt-20 px-4 py-20 sm:px-8">
      <div className="mx-auto max-w-[1280px]">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="mb-3 text-xs font-medium tracking-[0.16em] text-emerald uppercase">
              Organizational Intelligence Map
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              A living network of{' '}
              <span className="text-gradient-emerald">strategy, work & outcomes</span>
            </h2>
            <p className="mt-3 text-sm text-muted sm:text-base">
              Explore the interactive graph — hover nodes to highlight dependencies,
              click to inspect context and system structure.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-emerald px-4 py-2.5 text-sm font-semibold text-navy-950 shadow-[0_0_24px_rgba(34,197,94,0.35)] transition hover:bg-neon sm:self-auto"
          >
            Open full dashboard
            <ArrowUpRight size={15} />
          </Link>
        </div>

        <OrgMapWorkspace variant="embedded" />
      </div>
    </section>
  )
}

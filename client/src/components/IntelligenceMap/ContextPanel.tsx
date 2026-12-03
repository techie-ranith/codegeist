import { AtSign, Calendar, Crown, MessageSquare, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { insightsNow } from '../../services'
import { useStoreVersion } from '../../services/store'
import type { Insight } from '../../data/types'
import { InsightCard } from '../ui/InsightCard'
import { SectionLabel } from '../ui/Card'

type Props = {
  selectedNodeId: string | null
  onSelectNode?: (id: string) => void
  /** Page-specific cards; defaults to the workspace insights. */
  insights?: Insight[]
  label?: string
}

const TOOLBAR = [
  { icon: AtSign, label: 'Mentions', to: '/ask' },
  { icon: Crown, label: 'Owners', to: '/explore?type=person' },
  { icon: Calendar, label: 'Timeline', to: '/boards?view=timeline' },
  { icon: MessageSquare, label: 'Comments', to: '/dashboards/decisions' },
]

export function ContextPanel({ selectedNodeId, onSelectNode, insights, label = 'C1 Context' }: Props) {
  useStoreVersion()
  const source = insights ?? insightsNow()
  const alerts = [...source].sort((a, b) => {
    if (a.relatedNodeId === selectedNodeId) return -1
    if (b.relatedNodeId === selectedNodeId) return 1
    return 0
  })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <SectionLabel>{label}</SectionLabel>
        <Sparkles size={13} className="text-emerald-500" aria-hidden />
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {alerts.map((alert) => (
          <InsightCard
            key={alert.id}
            insight={alert}
            active={alert.relatedNodeId === selectedNodeId}
            onSelect={onSelectNode ? () => onSelectNode(alert.relatedNodeId) : undefined}
          />
        ))}
      </div>

      <div className="flex items-center gap-1 border-t border-slate-200/80 px-3 py-2">
        {TOOLBAR.map(({ icon: Icon, label: l, to }) => (
          <Link
            key={l}
            to={to}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label={l}
            title={l}
          >
            <Icon size={14} />
          </Link>
        ))}
      </div>
    </div>
  )
}

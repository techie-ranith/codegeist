import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, Folder, FileText } from 'lucide-react'
import { getNode, type SystemItem } from './mapData'
import { SYSTEM_TREE } from '../../data/workspace'
import { SectionLabel } from '../ui/Card'

const DOT: Record<NonNullable<SystemItem['status']>, { cls: string; label: string }> = {
  ok: { cls: 'bg-emerald-400', label: 'Healthy' },
  warn: { cls: 'bg-amber-400', label: 'Watch' },
  error: { cls: 'bg-rose-400', label: 'Needs attention' },
}

function TreeNode({ item, depth = 0 }: { item: SystemItem; depth?: number }) {
  const hasChildren = Boolean(item.children?.length)
  const [open, setOpen] = useState(depth < 2)
  const navigate = useNavigate()

  return (
    <div>
      <button
        type="button"
        className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[12px] text-slate-700 hover:bg-slate-100"
        style={{ paddingLeft: 6 + depth * 12 }}
        aria-expanded={hasChildren ? open : undefined}
        onClick={() => {
          if (hasChildren) setOpen((v) => !v)
          else if (item.entityId) navigate(`/dashboards/mission-control?focus=${item.entityId}`)
        }}
      >
        {hasChildren ? (
          open ? (
            <ChevronDown size={12} className="shrink-0 text-slate-400" />
          ) : (
            <ChevronRight size={12} className="shrink-0 text-slate-400" />
          )
        ) : (
          <span className="w-3" />
        )}
        {hasChildren ? (
          <Folder size={13} className="shrink-0 text-slate-400" />
        ) : (
          <FileText size={13} className="shrink-0 text-slate-400" />
        )}
        <span className="truncate font-medium">{item.label}</span>
        {item.status && (
          <span
            className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${DOT[item.status].cls}`}
            role="img"
            aria-label={DOT[item.status].label}
            title={DOT[item.status].label}
          />
        )}
      </button>
      {hasChildren && open && (
        <div>
          {item.children!.map((child) => (
            <TreeNode key={child.id} item={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

type Props = {
  selectedNodeId: string | null
}

export function SystemTree({ selectedNodeId }: Props) {
  const node = selectedNodeId ? getNode(selectedNodeId) : undefined
  const tree = node?.systemTree ?? SYSTEM_TREE

  return (
    <div className="flex h-full min-h-0 flex-col border-t border-slate-200/80">
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <SectionLabel>System</SectionLabel>
        <span className="truncate text-[11px] font-medium text-slate-500">
          {node?.label ?? 'Projects'}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {tree.map((item) => (
          <TreeNode key={item.id} item={item} />
        ))}
      </div>
    </div>
  )
}

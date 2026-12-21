import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Flag, FolderKanban, Gavel, Play, Search, Ticket, User, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PageFrame, PageHeader } from '../components/shell/PageFrame'
import {
  AiTag,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  GradePill,
  IllustrativeNote,
  Money,
  Pill,
  Segmented,
  Skeleton,
  SkeletonCard,
  StatusBadge,
} from '../components/ui'
import { FlowGraph, buildFlow } from '../components/graph/FlowGraph'
import { useAsync } from '../hooks/useAsync'
import { useDebounced } from '../hooks/useDebounced'
import { getEntityDetail, search, simulateNow, type EntityDetail, type SearchType } from '../services'
import type { GraphEntity, Relationship } from '../data/types'

const TYPES: { value: SearchType | 'all'; label: string; icon?: LucideIcon }[] = [
  { value: 'all', label: 'All' },
  { value: 'goal', label: 'Goals', icon: Flag },
  { value: 'decision', label: 'Decisions', icon: Gavel },
  { value: 'project', label: 'Projects', icon: FolderKanban },
  { value: 'issue', label: 'Issues', icon: Ticket },
  { value: 'team', label: 'Teams', icon: Users },
  { value: 'person', label: 'People', icon: User },
]

const ICON: Record<SearchType, LucideIcon> = { goal: Flag, decision: Gavel, project: FolderKanban, issue: Ticket, team: Users, person: User }

export function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const type = (params.get('type') as SearchType | 'all') ?? 'all'
  const id = params.get('id')
  const dq = useDebounced(q, 150)
  const results = useAsync(() => search(dq, type), [dq, type])

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all') next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  return (
    <PageFrame panel={false}>
      <div className="mx-auto max-w-[1280px] p-6">
        <PageHeader label="Explore" title="Search everything ImpactMesh knows" description="Goals, decisions, projects, Jira issues, teams and people — with their relationships." />
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-surface px-3 focus-within:border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-100">
              <Search size={14} className="text-slate-400" />
              <label htmlFor="explore-q" className="sr-only">
                Search
              </label>
              <input
                id="explore-q"
                value={q}
                onChange={(e) => set({ q: e.target.value })}
                placeholder="Search by name or key, e.g. ERP-12, auth, Priya"
                className="h-10 flex-1 bg-transparent text-[13px] outline-none placeholder:text-slate-400"
              />
            </div>
            <div className="mt-2 overflow-x-auto pb-1">
              <Segmented<SearchType | 'all'> size="xs" label="Type" value={type} onChange={(t) => set({ type: t })} options={TYPES.map((t) => ({ value: t.value, label: t.label }))} />
            </div>
            <div className="mt-3">
              {results.loading && !results.data ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12" />
                  ))}
                </div>
              ) : results.error ? (
                <ErrorState error={results.error} onRetry={results.reload} />
              ) : !results.data?.length ? (
                <EmptyState title="No results" body={`Nothing matches “${q}”.`} />
              ) : (
                <ul className="max-h-[calc(100dvh-260px)] space-y-1 overflow-y-auto pr-1" aria-label="Search results">
                  <li className="px-1 pb-1 font-mono text-[10.5px] text-slate-400">{results.data.length} results</li>
                  {results.data.map((r) => {
                    const Icon = ICON[r.type]
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => set({ id: r.id })}
                          aria-current={r.id === id}
                          className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                            r.id === id ? 'border-emerald-200 bg-emerald-50/60' : 'border-transparent hover:bg-surface'
                          }`}
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-slate-500 shadow-sm">
                            <Icon size={13} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              {r.ref && <span className="font-mono text-[10.5px] text-slate-400">{r.ref}</span>}
                              <span className="truncate text-[12.5px] font-medium text-slate-800">{r.title}</span>
                            </span>
                            <span className="block truncate text-[11px] text-slate-500">{r.subtitle}</span>
                          </span>
                          {r.health && <span className={`h-2 w-2 shrink-0 rounded-full ${r.health === 'attention' ? 'bg-rose-400' : r.health === 'watch' ? 'bg-amber-400' : r.health === 'healthy' ? 'bg-emerald-400' : 'bg-blue-400'}`} title={r.health} />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
          <div>{id ? <EntityView id={id} /> : <EmptyState title="Select something to explore" body="Pick a result to see its relationships as a graph." icon={<Search size={18} />} />}</div>
        </div>
      </div>
    </PageFrame>
  )
}

function EntityView({ id }: { id: string }) {
  const { data, loading, error, reload } = useAsync(() => getEntityDetail(id), [id])
  if (loading && !data) return <SkeletonCard lines={10} />
  if (error || !data) return <ErrorState error={error} onRetry={reload} title="Could not load this item" />
  return <EntityDetailView d={data} />
}

function EntityDetailView({ d }: { d: EntityDetail }) {
  const flow = useMemo(() => {
    const self: GraphEntity = {
      id: d.ref.id,
      type: d.ref.type === 'person' ? 'team' : d.ref.type,
      label: d.ref.label,
      health: d.ref.health,
      grade: d.ref.grade,
      slackDays: 0,
      description: '',
      ref: 'ref' in d.ref ? d.ref.ref : undefined,
    }
    const others = new Map<string, GraphEntity>()
    const rank = new Map<string, number>([[self.id, 1]])
    const rels: Relationship[] = []
    const add = (o: EntityDetail['incoming'][number], dir: 'in' | 'out', i: number) => {
      others.set(o.other.id, { id: o.other.id, type: o.other.type, label: o.other.label, ref: o.other.ref, health: o.other.health, grade: o.other.grade, slackDays: 0, description: '' })
      rank.set(o.other.id, dir === 'in' ? 0 : 2)
      rels.push({
        id: `${o.rel.id}-${dir}-${i}`,
        from: dir === 'in' ? o.other.id : self.id,
        to: dir === 'in' ? self.id : o.other.id,
        kind: (o.rel.kind as Relationship['kind']) ?? 'depends',
        label: o.rel.label,
        source: o.rel.source,
        confirmed: o.rel.confirmed,
        critical: o.rel.critical,
      })
    }
    d.incoming.forEach((o, i) => add(o, 'in', i))
    d.outgoing.forEach((o, i) => add(o, 'out', i))
    return buildFlow({
      entities: [self, ...others.values()],
      relationships: rels,
      size: 'sm',
      colGap: 230,
      rowGap: 130,
      rankOf: (e) => rank.get(e.id),
      nodeData: (e) => ({ selected: e.id === self.id, floor: d.ref.type === 'person' && e.id === self.id ? 'violet' : undefined }),
    })
  }, [d])

  const all = [...d.incoming.map((x) => ({ ...x, dir: 'in' as const })), ...d.outgoing.map((x) => ({ ...x, dir: 'out' as const }))]
  const exposure = d.facts.some((f) => f.label === '30-day slip exposure') ? simulateNow(d.ref.id, 30) : null

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-slate-500 uppercase">{d.ref.type}</p>
            <div className="mt-1 flex items-center gap-2">
              {'ref' in d.ref && d.ref.ref && <span className="font-mono text-[12px] text-slate-400">{d.ref.ref}</span>}
              <h2 className="text-[18px] font-semibold tracking-tight text-slate-900">{d.ref.label}</h2>
              {d.ref.type !== 'person' && <GradePill grade={d.ref.grade} note={'gradeNote' in d.ref ? d.ref.gradeNote : undefined} />}
            </div>
            <p className="mt-1 text-[12.5px] text-slate-500">{d.description}</p>
          </div>
          <div className="flex items-center gap-2">
            {d.ref.type !== 'person' && <StatusBadge health={d.ref.health} />}
            {d.ref.type !== 'person' && d.ref.type !== 'team' && (
              <Button size="sm" to={`/simulator?target=${d.ref.id}&days=14`} icon={<Play size={12} />}>
                Simulate
              </Button>
            )}
            {!d.ref.href.startsWith('/explore') && (
              <Button size="sm" variant="primary" to={d.ref.href} icon={<ArrowUpRight size={12} />}>
                Open
              </Button>
            )}
          </div>
        </div>
        {d.facts.length > 0 && (
          <dl className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
            {d.facts.map((f) => (
              <div key={f.label} className="rounded-lg bg-slate-50 px-3 py-2">
                <dt className="text-[10.5px] text-slate-500">{f.label}</dt>
                <dd className="mt-0.5 font-mono text-[12.5px] text-slate-800 capitalize">
                  {f.label === '30-day slip exposure' && exposure ? (
                    <Money value={exposure.totals.total} calculations={exposure.calculations} size="sm" />
                  ) : (
                    f.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {exposure && <IllustrativeNote className="mt-2" />}
      </Card>
      <Card padded={false} className="overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-2.5">
          <p className="font-mono text-[11px] tracking-[0.14em] text-slate-500 uppercase">Relationships</p>
        </div>
        <div className="h-[340px] bg-canvas">
          {all.length ? (
            <FlowGraph nodes={flow.nodes} edges={flow.edges} ariaLabel={`Relationships of ${d.ref.label}`} fitKey={d.ref.id} fitPadding={0.15} />
          ) : (
            <div className="p-6">
              <EmptyState title="No relationships" body="Nothing is linked to this item yet." />
            </div>
          )}
        </div>
      </Card>
      {all.length > 0 && (
        <Card>
          <CardHeader label="Linked items" title={`${all.length} relationships`} />
          <ul className="divide-y divide-slate-100">
            {all.map((x, i) => (
              <li key={i} className="flex items-center gap-2 py-2 text-[12.5px]">
                <Pill tone="neutral">{x.dir === 'in' ? '← in' : 'out →'}</Pill>
                <span className="text-slate-500">{x.rel.label}</span>
                <Link to={x.other.href} className="min-w-0 flex-1 truncate font-medium text-slate-800 hover:text-emerald-700">
                  {x.other.ref && <span className="mr-1 font-mono text-[11px] text-slate-400">{x.other.ref}</span>}
                  {x.other.label}
                </Link>
                {x.rel.source === 'ai-inferred' && !x.rel.confirmed ? <AiTag /> : <span className="text-[10.5px] text-slate-400 capitalize">{x.rel.source}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

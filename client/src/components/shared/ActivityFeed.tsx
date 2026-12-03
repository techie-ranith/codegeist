import { Link } from 'react-router-dom'
import { AlertOctagon, CheckCircle2, FileUp, PencilLine, Sparkles } from 'lucide-react'
import type { ActivityItem } from '../../data/types'
import { NOW_ISO, acceptRelationship, personName, rejectRelationship, relationshipsNow } from '../../services'
import { useStoreVersion } from '../../services/store'
import { relativeTime } from '../../lib/format'
import { AiTag, Button, Pill, useToast } from '../ui'
import { useCan } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'

const ICON = {
  'decision-approved': { icon: CheckCircle2, cls: 'text-emerald-500 bg-emerald-50' },
  'ticket-blocked': { icon: AlertOctagon, cls: 'text-rose-500 bg-rose-50' },
  'ai-link': { icon: Sparkles, cls: 'text-emerald-600 bg-emerald-50' },
  'input-updated': { icon: PencilLine, cls: 'text-blue-500 bg-blue-50' },
  'report-published': { icon: FileUp, cls: 'text-violet-500 bg-violet-50' },
}

export function ActivityFeed({ items, limit = 6 }: { items: ActivityItem[]; limit?: number }) {
  useStoreVersion()
  const toast = useToast()
  const run = useWrite()
  const canReview = useCan('relationships.review')
  const rels = relationshipsNow()
  return (
    <ol className="space-y-1">
      {items.slice(0, limit).map((a) => {
        const I = ICON[a.kind]
        const rel = a.relationshipId ? rels.find((r) => r.id === a.relationshipId) : undefined
        const pending = rel && rel.source === 'ai-inferred' && !rel.confirmed && !rel.rejected
        return (
          <li key={a.id} className="flex gap-3 rounded-lg px-1 py-2">
            <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${I.cls}`}>
              <I.icon size={14} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] leading-snug text-slate-700">
                {a.href ? (
                  <Link to={a.href} className="hover:text-emerald-700 hover:underline">
                    {a.text}
                  </Link>
                ) : (
                  a.text
                )}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400">
                  {personName(a.actorId)} · {relativeTime(a.at, NOW_ISO)}
                </span>
                {a.kind === 'ai-link' && rel && (
                  <>
                    {pending && <AiTag />}
                    {pending && !canReview ? (
                      <Pill tone="ai">Awaiting review</Pill>
                    ) : pending ? (
                      <span className="inline-flex gap-1">
                        <Button
                          size="xs"
                          variant="subtle"
                          onClick={() =>
                            run(() => acceptRelationship(rel.id), {
                              onSuccess: () => toast({ tone: 'success', title: 'Link accepted', body: `“${rel.label}” is now a confirmed relationship.` }),
                            })
                          }
                        >
                          Accept
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            run(() => rejectRelationship(rel.id), {
                              onSuccess: () => toast({ tone: 'info', title: 'Link rejected', body: 'It will no longer affect simulations.' }),
                            })
                          }
                        >
                          Reject
                        </Button>
                      </span>
                    ) : rel.rejected ? (
                      <Pill tone="minor">Rejected</Pill>
                    ) : (
                      <Pill tone="healthy">Accepted</Pill>
                    )}
                  </>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

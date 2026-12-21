import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, CheckCircle2, CircleDashed, ExternalLink, FileText, Play, Printer, UploadCloud } from 'lucide-react'
import { PageFrame, PageHeader } from '../components/shell/PageFrame'
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  ConfidenceBar,
  EmptyState,
  ErrorState,
  IllustrativeNote,
  Modal,
  Money,
  PageSkeleton,
  Pill,
  SkeletonCard,
  useToast,
} from '../components/ui'
import { FlowGraph } from '../components/graph/FlowGraph'
import { simulationFlow } from '../components/shared/impactGraph'
import { useAsync } from '../hooks/useAsync'
import { useWrite } from '../hooks/useWrite'
import { usePlatform } from '../forge/Platform'
import { ExternalLink as OutboundLink } from '../components/shared/ExternalLink'
import { describeNode, getReport, getReports, personName, publishReport, type ReportView } from '../services'
import { explainSimulation } from '../services/explain'
import { shortDate, usd } from '../lib/format'

export function ReportsPage() {
  const { data, loading, error, reload } = useAsync(getReports, [])
  const navigate = useNavigate()
  return (
    <PageFrame>
      <div className="mx-auto max-w-[1100px] p-6">
        <PageHeader
          label="Reports"
          title="Impact reports"
          description="Scenario write-ups generated from the Impact Simulator. Publishing to Confluence always needs approval."
          actions={
            <Button variant="primary" to="/simulator" icon={<Play size={13} />}>
              New from Simulator
            </Button>
          }
        />
        {loading && !data ? (
          <SkeletonCard lines={8} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState icon={<FileText size={18} />} title="No reports yet" body="Run a simulation and choose “Create report”." action={<Button to="/simulator">Open Simulator</Button>} />
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Report</th>
                  <th className="px-3 py-2.5 font-medium">Scenario</th>
                  <th className="px-3 py-2.5 font-medium">Author</th>
                  <th className="px-3 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 text-right font-medium">Exposure</th>
                  <th className="px-4 py-2.5 font-medium">Confluence</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr
                    key={r.id}
                    tabIndex={0}
                    onClick={() => navigate(`/reports/${r.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/reports/${r.id}`)}
                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                  >
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800">{r.title}</span>
                      <span className="block text-[11px] text-slate-500">{r.summary}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {r.target?.label} · <span className="font-mono">{r.delayDays}d</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <Avatar initials={r.author?.initials ?? 'Y'} teamId={r.author?.teamId} size={18} title={personName(r.authorId)} />
                        {personName(r.authorId)}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11.5px] text-slate-600">{shortDate(r.createdAt)}</td>
                    <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Money value={r.result.totals.total} calculations={r.result.calculations} short size="sm" />
                    </td>
                    <td className="px-4 py-3">
                      {r.published ? (
                        <Pill tone="healthy" icon={<CheckCircle2 size={10} />}>
                          Published to Confluence
                        </Pill>
                      ) : (
                        <Pill tone="minor" icon={<CircleDashed size={10} />}>
                          Draft
                        </Pill>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        <IllustrativeNote className="mt-3" />
      </div>
    </PageFrame>
  )
}

export function ReportViewPage() {
  const { id = '' } = useParams()
  const { data, loading, error, reload } = useAsync(() => getReport(id), [id])
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const platform = usePlatform()
  const run = useWrite()
  const canPublish = platform.can('reports.publish')
  const space = platform.context?.reportSpaceKey ?? ''
  const spaceMissing = platform.forge && !space

  if (loading && !data) {
    return (
      <PageFrame panel={false}>
        <div className="mx-auto max-w-[880px] p-6">
          <PageSkeleton cards={2} label="Loading report" />
        </div>
      </PageFrame>
    )
  }
  if (error || !data) {
    return (
      <PageFrame panel={false}>
        <div className="mx-auto max-w-[880px] p-6">
          <ErrorState error={error} onRetry={reload} title="Report not found" />
        </div>
      </PageFrame>
    )
  }

  const { report, interventions } = data
  const publish = async () => {
    setBusy(true)
    const ok = await run(() => publishReport(report.id), {
      failureTitle: 'Not published',
      onSuccess: ({ url }) =>
        toast({
          tone: 'success',
          title: 'Published to Confluence',
          body: report.title,
          // Inside Forge a plain link would navigate the app's own iframe away; the
          // "open in Confluence" button that replaces Publish routes it correctly.
          ...(platform.forge ? {} : { action: { label: 'Open page ↗', href: url } }),
        }),
    })
    setBusy(false)
    if (ok) setConfirm(false)
  }

  return (
    <PageFrame panel={false}>
      <div className="mx-auto max-w-[880px] p-6 print:p-0">
        <div className="no-print mb-4 flex items-center justify-between">
          <Link to="/reports" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
            <ArrowLeft size={13} /> All reports
          </Link>
          <div className="flex items-center gap-2">
            {!platform.forge && (
              <Button icon={<Printer size={13} />} onClick={() => window.print()}>
                Print
              </Button>
            )}
            {report.published ? (
              <OutboundLink
                href={report.confluenceUrl ?? '#'}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
              >
                <ExternalLink size={13} /> Published · open in Confluence
              </OutboundLink>
            ) : canPublish ? (
              <Button variant="primary" icon={<UploadCloud size={13} />} onClick={() => setConfirm(true)}>
                Publish to Confluence
              </Button>
            ) : (
              <span className="text-[11.5px] text-slate-500">Publishing needs the CEO, CFO, CTO or PMO role</span>
            )}
          </div>
        </div>
        <ReportDocument report={report} interventions={interventions} />
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        icon={<BookOpen size={17} />}
        title="Approve Confluence publish"
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
            <Button variant="primary" onClick={publish} disabled={busy || spaceMissing}>
              {busy ? 'Publishing…' : 'Confirm & publish'}
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] text-slate-500">Nothing is written to Confluence until you confirm. ImpactMesh will create exactly this page:</p>
        <dl className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 text-[12.5px]">
          {(
            [
              ['Space', platform.forge ? space || 'Not set — an admin chooses it in Admin → Connections' : 'PMO · Program Management'],
              ['Parent page', platform.forge ? (platform.context?.reportUnderParent ? 'The configured reports page' : 'Space home') : 'Impact Reports'],
              ['Title', report.title],
              ['Sections', 'Summary · Exposure & formulas · Affected items · Interventions · Assumptions'],
              ['Labels', platform.forge ? 'impactmesh' : 'impactmesh, illustrative'],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[110px_1fr] gap-3 px-3 py-2.5">
              <dt className="text-slate-500">{k}</dt>
              <dd className="text-slate-800">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11px] text-slate-400">
          {platform.forge
            ? 'Scope used: write:confluence-content · Created as you. The figures are frozen at this moment, so the page won’t drift when inputs change.'
            : 'Scope used: write:confluence-content · Demo mode: nothing leaves this browser.'}
        </p>
      </Modal>
    </PageFrame>
  )
}

function ReportDocument({ report, interventions }: { report: ReportView; interventions: Awaited<ReturnType<typeof getReport>>['interventions'] }) {
  const r = report.result
  const ex = useMemo(() => explainSimulation(r), [r])
  const flow = useMemo(() => simulationFlow(r, { runId: report.id, animate: false, size: 'sm' }), [r, report.id])
  const affected = r.affected.filter((a) => a.depth > 0)
  return (
    <article className="rounded-2xl border border-slate-200 bg-surface p-8 shadow-sm print:border-0 print:shadow-none">
      <header className="border-b border-slate-100 pb-5">
        <p className="font-mono text-[11px] tracking-[0.14em] text-emerald-600 uppercase">ImpactMesh · Impact report</p>
        <h1 className="mt-2 text-[24px] font-semibold tracking-tight text-slate-900">{report.title}</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">
          {personName(report.authorId)} · {shortDate(report.createdAt)} · scenario: {report.target?.label} slips {report.delayDays} days ·{' '}
          {report.published ? 'Published to Confluence' : 'Draft'}
        </p>
        <p className="mt-2 inline-block rounded-md bg-amber-50 px-2 py-1 text-[11px] text-amber-700">Illustrative — demo assumptions</p>
      </header>

      <section className="mt-6">
        <h2 className="text-[14px] font-semibold text-slate-900">Summary</h2>
        <p className="mt-1 text-[13px] font-medium text-slate-800">{ex.headline}</p>
        <div className="mt-2 space-y-2 text-[13px] leading-relaxed text-slate-700">
          {ex.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">Numbers and wording from the ImpactMesh engine · no AI guesses</p>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-[1fr_1fr]">
        <div>
          <h2 className="text-[14px] font-semibold text-slate-900">Financial exposure</h2>
          <div className="mt-1">
            <Money value={r.totals.total} calculations={r.calculations} size="xl" />
          </div>
          <table className="mt-3 w-full text-[12px]">
            <tbody>
              {r.calculations.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 align-top">
                  <td className="py-1.5 pr-2 text-slate-500">{c.label}</td>
                  <td className="py-1.5 font-mono text-[11px] text-slate-800">{c.expression}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="text-[14px] font-semibold text-slate-900">Confidence</h2>
          <div className="mt-2">
            <ConfidenceBar confirmed={r.confidence.confirmed} inferred={r.confidence.inferred} />
          </div>
          <h2 className="mt-5 text-[14px] font-semibold text-slate-900">Affected ({affected.length})</h2>
          <ul className="mt-1 space-y-0.5 text-[12px] text-slate-700">
            {affected.map((a) => {
              const ref = describeNode(a.id)
              return (
                <li key={a.id} className="flex justify-between gap-2">
                  <span className="truncate">
                    <span className="text-slate-400 capitalize">{ref?.type} · </span>
                    {ref?.label}
                  </span>
                  <span className="font-mono text-rose-500">+{a.delayDays}d</span>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="text-[14px] font-semibold text-slate-900">Cascade</h2>
        <div className="mt-2 h-[260px] overflow-hidden rounded-xl border border-slate-200 bg-canvas">
          <FlowGraph nodes={flow.nodes} edges={flow.edges} interactive={false} controls={false} ariaLabel="Cascade" fitPadding={0.1} />
        </div>
      </section>

      <section className="mt-6">
        <h2 className="text-[14px] font-semibold text-slate-900">Interventions</h2>
        <table className="mt-2 w-full text-[12px]">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[11px] text-slate-500">
              <th className="py-1.5 font-medium">Option</th>
              <th className="py-1.5 text-right font-medium">Days recovered</th>
              <th className="py-1.5 text-right font-medium">$ avoided</th>
              <th className="py-1.5 text-right font-medium">Cost</th>
              <th className="py-1.5 text-right font-medium">Risk</th>
            </tr>
          </thead>
          <tbody>
            {interventions.map((i) => (
              <tr key={i.id} className="border-b border-slate-100">
                <td className="py-2 text-slate-800">
                  {i.title} {i.recommended && <Pill tone="healthy">Recommended</Pill>}
                </td>
                <td className="py-2 text-right font-mono">{i.daysRecovered}</td>
                <td className="py-2 text-right">
                  <Money value={i.avoided.result} calculations={[i.avoided]} size="sm" />
                </td>
                <td className="py-2 text-right">
                  <Money value={i.cost.result} calculations={[i.cost]} size="sm" />
                </td>
                <td className="py-2 text-right capitalize">{i.risk}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-6 rounded-xl bg-slate-50 p-4">
        <CardHeader label="Assumptions" className="mb-1" />
        <ul className="list-disc space-y-0.5 pl-5 text-[12px] text-slate-600">
          <li>Financial figures are computed from owned business inputs (Admin → Financial inputs); values are illustrative demo assumptions.</li>
          <li>Delay propagates along confirmed links{r.confidence.inferred ? ' and AI-inferred links' : ''}; slack on downstream items absorbs part of the slip.</li>
          <li>Total exposure = revenue timing + cost + delayed benefits ({usd(r.totals.total)}).</li>
        </ul>
      </section>
    </article>
  )
}

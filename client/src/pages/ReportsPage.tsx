import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, ExternalLink, FileText, Play, Printer, UploadCloud } from 'lucide-react'
import { PageFrame, PageHeader } from '../components/shell/PageFrame'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Modal,
  Money,
  PageSkeleton,
  Pill,
  SkeletonCard,
  DefinitionList,
  DefinitionRow,
  useToast } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { useWrite } from '../hooks/useWrite'
import { usePlatform } from '../forge/Platform'
import { ExternalLink as OutboundLink } from '../components/shared/ExternalLink'
import { describeNode, getReport, getReports, personName, publishReport, type ReportView } from '../services'
import { explainSimulation } from '../services/explain'
import { shortDate } from '../lib/format'

export function ReportsPage() {
  const { data, loading, error, reload } = useAsync(getReports, [])
  const navigate = useNavigate()
  return (
    <PageFrame>
      <div className="mx-auto max-w-[1000px] p-6">
        <PageHeader
          title="Reports"
          description="Write-ups you can share in Confluence."
          actions={
            <Button variant="primary" to="/simulator" icon={<Play size={13} />}>
              New report
            </Button>
          }
        />
        {loading && !data ? (
          <SkeletonCard lines={8} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState icon={<FileText size={18} />} title="No reports yet" body="Open What-if, pick something late and choose “Create report”." action={<Button to="/simulator">Open What-if</Button>} />
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11.5px] text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Report</th>
                  <th className="px-3 py-2.5 font-medium">By</th>
                  <th className="px-3 py-2.5 text-right font-medium">Cost</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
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
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {personName(r.authorId)} · {shortDate(r.createdAt)}
                    </td>
                    <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Money value={r.result.totals.total} calculations={r.result.calculations} short size="sm" />
                    </td>
                    <td className="px-4 py-3">
                      {r.published ? (
                        <Pill tone="healthy">In Confluence</Pill>
                      ) : (
                        <Pill tone="minor">Draft</Pill>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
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
                <ExternalLink size={13} /> Open in Confluence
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
        <DefinitionList className="mt-3">
          {(
            [
              ['Space', platform.forge ? space || 'Not set — an admin chooses it in Admin → Connections' : 'PMO · Program Management'],
              ['Parent page', platform.forge ? (platform.context?.reportUnderParent ? 'The configured reports page' : 'Space home') : 'Impact Reports'],
              ['Title', report.title],
              ['Sections', 'Summary · Exposure & formulas · Affected items · Interventions · Assumptions'],
              ['Labels', platform.forge ? 'impactmesh' : 'impactmesh, illustrative'],
            ] as const
          ).map(([k, v]) => (
            <DefinitionRow key={k} label={k}>
              {v}
            </DefinitionRow>
          ))}
        </DefinitionList>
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
  const affected = r.affected.filter((a) => a.depth > 0)
  return (
    <article className="rounded-2xl border border-slate-200 bg-surface p-8 shadow-sm print:border-0 print:shadow-none">
      <header className="border-b border-slate-100 pb-5">
        <h1 className="text-[24px] font-semibold tracking-tight text-slate-900">{report.title}</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">
          {personName(report.authorId)} · {shortDate(report.createdAt)}
        </p>
      </header>

      <section className="mt-6">
        <h2 className="text-[14px] font-semibold text-slate-900">Summary</h2>
        <div className="mt-2 space-y-2 text-[13.5px] leading-relaxed text-slate-700">
          {ex.paragraphs
            .filter((p) => !/AI-inferred|Relationship review/.test(p))
            .map((p, i) => (
              <p key={i}>{p}</p>
            ))}
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-[1fr_1fr]">
        <div>
          <h2 className="text-[14px] font-semibold text-slate-900">What it costs</h2>
          <div className="mt-1">
            <Money value={r.totals.total} calculations={r.calculations} size="xl" />
          </div>
          <table className="mt-3 w-full text-[12px]">
            <tbody>
              {r.calculations.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 align-top">
                  <td className="py-1.5 pr-2 text-slate-500">{c.label.replace(/ · .*$/, '')}</td>
                  <td className="py-1.5 text-[12px] text-slate-800">{c.expression}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="text-[14px] font-semibold text-slate-900">Also delayed ({affected.length})</h2>
          <ul className="mt-1 space-y-0.5 text-[12px] text-slate-700">
            {affected.map((a) => {
              const ref = describeNode(a.id)
              return (
                <li key={a.id} className="flex justify-between gap-2">
                  <span className="truncate">{ref?.label}</span>
                  <span className="font-mono text-rose-500">+{a.delayDays}d</span>
                </li>
              )
            })}
          </ul>
        </div>
      </section>


      <section className="mt-6">
        <h2 className="text-[14px] font-semibold text-slate-900">Ways to fix it</h2>
        <table className="mt-2 w-full text-[12px]">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[11px] text-slate-500">
              <th className="py-1.5 font-medium">Option</th>
              <th className="py-1.5 text-right font-medium">Days won back</th>
              <th className="py-1.5 text-right font-medium">Saves</th>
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

    </article>
  )
}

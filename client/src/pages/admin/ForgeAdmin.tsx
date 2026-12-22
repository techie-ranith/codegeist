/**
 * Admin surfaces that only exist in the Forge app: where ImpactMesh reads from
 * and writes to on this site, and who holds which role. The server refuses all of
 * this to anyone but Jira administrators; the UI just says so up front.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Circle, Database, PlugZap, RotateCcw, Save, ShieldCheck, Trash2, UserPlus, XCircle } from 'lucide-react'
import { Button, Card, CardHeader, ErrorState, List, Pill, Segmented, SkeletonCard, useToast } from '../../components/ui'
import { usePlatform } from '../../forge/Platform'
import { useWrite } from '../../hooks/useWrite'
import type { Persona } from '../../data/types'
import { PERMISSIONS, PERSONAS, PERSONA_ORDER, type CapabilityKey } from '../../state/personas'

type AppConfig = {
  mode: 'demo' | 'live'
  clock: 'frozen' | 'live'
  projectKeys: string[]
  projectTeam: Record<string, string>
  defaultProjectKey: string
  decisionSpaceKeys: string[]
  decisionLabels: string[]
  reportSpaceKey: string
  reportParentPageId: string
  fields: { startDate: string; flagged: string }
  blockedStatusNames: string[]
  groupRoles: Record<string, Persona>
  maxIssues: number
}

/** One line of the server's connection test (`admin.checkConnections`). */
type ConnectionCheck = { id: string; label: string; status: 'ok' | 'warn' | 'error' | 'skip'; detail: string }

const CHECK_ICON = {
  ok: <CheckCircle2 size={14} className="text-emerald-600" />,
  warn: <AlertTriangle size={14} className="text-amber-600" />,
  error: <XCircle size={14} className="text-rose-500" />,
  skip: <Circle size={14} className="text-slate-300" />,
}

const list = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
const pairs = (s: string) => Object.fromEntries(list(s).map((p) => p.split('=').map((x) => x.trim()) as [string, string]))
const showPairs = (r: Record<string, string>) =>
  Object.entries(r)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ')

export function ConnectionsTab() {
  const platform = usePlatform()
  const admin = platform.can('admin')
  const toast = useToast()
  const run = useWrite()
  const [cfg, setCfg] = useState<AppConfig | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  /** The last connection test, for the form as it was then; cleared when the form changes. */
  const [checks, setChecks] = useState<ConnectionCheck[] | null>(null)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    if (!admin) return
    platform
      .call<AppConfig>('admin.getConfig')
      .then((c) => {
        setCfg(c)
        setForm({
          projectKeys: c.projectKeys.join(', '),
          projectTeam: showPairs(c.projectTeam),
          defaultProjectKey: c.defaultProjectKey,
          decisionSpaceKeys: c.decisionSpaceKeys.join(', '),
          decisionLabels: c.decisionLabels.join(', '),
          reportSpaceKey: c.reportSpaceKey,
          reportParentPageId: c.reportParentPageId,
          blockedStatusNames: c.blockedStatusNames.join(', '),
          groupRoles: showPairs(c.groupRoles),
          startDate: c.fields.startDate,
          flagged: c.fields.flagged,
          maxIssues: String(c.maxIssues),
        })
      })
      .catch((e: unknown) => setError(e instanceof Error ? e : new Error(String(e))))
  }, [admin, platform])

  if (!admin) {
    return (
      <Card>
        <CardHeader label="Connections" title="Managed by your Jira administrators" />
        <p className="text-[12.5px] text-slate-600">
          Only Jira administrators can change where ImpactMesh reads from and publishes to. This site is in{' '}
          <strong>{platform.context?.mode === 'live' ? 'live' : 'demo'}</strong> mode.
        </p>
      </Card>
    )
  }
  if (error) return <ErrorState error={error} />
  if (!cfg) return <SkeletonCard lines={8} />

  const set = (k: string) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setChecks(null)
  }

  const save = async (patch: Partial<AppConfig>, done: string) => {
    setBusy(true)
    const saved = await run(() => platform.call<AppConfig>('admin.setConfig', { patch }), {
      failureTitle: 'Settings not saved',
      onSuccess: (c) => {
        setCfg(c)
        toast({ tone: 'success', title: 'Settings saved', body: done })
      },
    })
    // Mode or project changes alter what the whole app shows.
    if (saved) await run(() => platform.refresh(true), { failureTitle: 'Saved, but reloading the workspace failed' })
    setBusy(false)
  }

  const formPatch = (): Partial<AppConfig> => ({
    projectKeys: list(form.projectKeys),
    projectTeam: pairs(form.projectTeam),
    defaultProjectKey: form.defaultProjectKey,
    decisionSpaceKeys: list(form.decisionSpaceKeys),
    decisionLabels: list(form.decisionLabels),
    reportSpaceKey: form.reportSpaceKey,
    reportParentPageId: form.reportParentPageId,
    blockedStatusNames: list(form.blockedStatusNames),
    groupRoles: pairs(form.groupRoles) as Record<string, Persona>,
    fields: { startDate: form.startDate, flagged: form.flagged },
    maxIssues: Number(form.maxIssues),
  })

  const test = async () => {
    setTesting(true)
    await run(() => platform.call<ConnectionCheck[]>('admin.checkConnections', { patch: formPatch() }), {
      failureTitle: 'Couldn’t test the connections',
      onSuccess: setChecks,
    })
    setTesting(false)
  }

  const goLive = () => save({ ...formPatch(), mode: 'live' }, 'Now reading this site’s Jira and Confluence, on today’s date.')
  const backToSample = () => save({ mode: 'demo' }, 'Now showing the sample workspace, on its own demo date.')

  const saveForm = () =>
    save(
      {
        projectKeys: list(form.projectKeys),
        projectTeam: pairs(form.projectTeam),
        defaultProjectKey: form.defaultProjectKey,
        decisionSpaceKeys: list(form.decisionSpaceKeys),
        decisionLabels: list(form.decisionLabels),
        reportSpaceKey: form.reportSpaceKey,
        reportParentPageId: form.reportParentPageId,
        blockedStatusNames: list(form.blockedStatusNames),
        groupRoles: pairs(form.groupRoles) as Record<string, Persona>,
        fields: { startDate: form.startDate, flagged: form.flagged },
        maxIssues: Number(form.maxIssues),
      },
      'Connections updated.',
    )

  const reset = () =>
    run(() => platform.call<{ seeded: boolean }>('admin.seed', { force: true }), {
      failureTitle: 'Reset failed',
      onSuccess: async () => {
        await platform.refresh(true)
        toast({ tone: 'success', title: 'Sample data reset', body: 'Relationships, financial inputs, rules and reports are back to the sample workspace.' })
      },
    })

  const live = cfg.mode === 'live'
  const liveError = platform.context?.liveError
  const noProjects = list(form.projectKeys ?? '').length === 0
  const blocking = checks?.some((c) => c.status === 'error') ?? false

  return (
    <div className="space-y-4">
      <Card selected={!live}>
        <CardHeader
          label="Setup"
          title={live ? 'Connected to this site’s data' : 'Connect your Jira and Confluence'}
          actions={
            <Pill tone={live ? (liveError ? 'watch' : 'healthy') : 'info'} icon={<Database size={10} />}>
              {live ? (liveError ? 'Live · not readable' : 'Live data') : 'Sample data'}
            </Pill>
          }
        />
        {live ? (
          <p className="text-[12.5px] text-slate-600">
            {liveError
              ? `Live mode is on, but the last read failed: ${liveError} Everyone sees sample data, and changes are paused, until it works. Fix the settings below and test them, or go back to sample data.`
              : `ImpactMesh reads ${cfg.projectKeys.join(', ')}${cfg.decisionSpaceKeys.length ? ` and decisions in ${cfg.decisionSpaceKeys.join(', ')}` : ''}, as each person viewing it. Relationships, financial inputs and rules you edited in the sample stay as they are.`}
          </p>
        ) : (
          <ol className="list-decimal space-y-0.5 pl-5 text-[12.5px] text-slate-600">
            <li>
              Enter the <strong>Jira projects</strong> to read (required) and, optionally, the Confluence <strong>decision spaces</strong>.
            </li>
            <li>
              Set a <strong>report space</strong> and a <strong>default Jira project</strong> for approved actions.
            </li>
            <li>
              <strong>Test</strong> the connection, then <strong>switch to live data</strong>. You can come back to the sample at any time.
            </li>
          </ol>
        )}

        {checks && (
          <ul className="mt-3 space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/60 p-2.5" aria-label="Connection test results">
            {checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-[12px]">
                <span className="mt-px shrink-0">{CHECK_ICON[c.status]}</span>
                <span>
                  <span className="font-medium text-slate-800">{c.label}</span> <span className="text-slate-600">— {c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" icon={<PlugZap size={12} />} onClick={test} disabled={testing || busy}>
            {testing ? 'Testing…' : 'Test connections'}
          </Button>
          {live ? (
            <Button size="sm" icon={<RotateCcw size={12} />} onClick={backToSample} disabled={busy}>
              Back to sample data
            </Button>
          ) : (
            <Button size="sm" variant="primary" icon={<Database size={12} />} onClick={goLive} disabled={busy || noProjects || blocking}>
              Save & switch to live data
            </Button>
          )}
          {!live && (noProjects || blocking) && (
            <span className="text-[11px] text-slate-500">{noProjects ? 'Add a Jira project first.' : 'Fix the failed checks first.'}</span>
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader label="Data" title="What ImpactMesh reads" />
          <div className="space-y-3 text-[12.5px]">
            <div>
              <p className="text-xs font-medium text-slate-700">Clock</p>
              <div className="mt-1.5">
                <Segmented<AppConfig['clock']>
                  size="xs"
                  label="Clock"
                  value={cfg.clock}
                  onChange={(clock) => save({ clock }, clock === 'live' ? 'Using today’s date.' : 'Using the frozen demo date.')}
                  options={[
                    { value: 'frozen', label: 'Frozen demo date' },
                    { value: 'live', label: 'Today' },
                  ]}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Set automatically when you switch between sample and live data. The sample’s “days stalled” figures assume its frozen date.
              </p>
            </div>
            <Field label="Jira projects to read" hint="Required for live mode. Comma-separated keys; live mode reads only these.">
              <input value={form.projectKeys} onChange={set('projectKeys')} className={INPUT} placeholder="PLAT, GRW" />
            </Field>
            <Field label="Project → team" hint="platform, growth, finance or operations.">
              <input value={form.projectTeam} onChange={set('projectTeam')} className={INPUT} placeholder="PLAT=platform, GRW=growth" />
            </Field>
            <Field label="Blocked status names" hint="Jira has no “blocked” category; these statuses count as blocked.">
              <input value={form.blockedStatusNames} onChange={set('blockedStatusNames')} className={INPUT} />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Start date field">
                <input value={form.startDate} onChange={set('startDate')} className={INPUT} placeholder="customfield_10015" />
              </Field>
              <Field label="Flagged field">
                <input value={form.flagged} onChange={set('flagged')} className={INPUT} placeholder="customfield_10021" />
              </Field>
              <Field label="Max issues">
                <input value={form.maxIssues} onChange={set('maxIssues')} className={INPUT} inputMode="numeric" />
              </Field>
            </div>
            <Field label="Decision spaces" hint="Confluence spaces scanned for decision records in live mode.">
              <input value={form.decisionSpaceKeys} onChange={set('decisionSpaceKeys')} className={INPUT} placeholder="ENG, STRAT" />
            </Field>
            <Field label="Decision labels">
              <input value={form.decisionLabels} onChange={set('decisionLabels')} className={INPUT} />
            </Field>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader label="Write-back" title="Where approved actions go" />
            <div className="space-y-3 text-[12.5px]">
              <Field label="Report space" hint="Confluence space key that published reports go to.">
                <input value={form.reportSpaceKey} onChange={set('reportSpaceKey')} className={INPUT} placeholder="PMO" />
              </Field>
              <Field label="Report parent page id" hint="Optional. Reports are created under this page.">
                <input value={form.reportParentPageId} onChange={set('reportParentPageId')} className={INPUT} inputMode="numeric" />
              </Field>
              <Field label="Default Jira project" hint="Used when an intervention’s project doesn’t exist on this site.">
                <input value={form.defaultProjectKey} onChange={set('defaultProjectKey')} className={INPUT} placeholder="OPS" />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader label="Roles" title="Group → role" />
            <Field label="Mappings" hint="Atlassian group names. People get the role of the first matching group.">
              <input value={form.groupRoles} onChange={set('groupRoles')} className={INPUT} placeholder="finance-leads=cfo, eng-managers=cto" />
            </Field>
          </Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" icon={<RotateCcw size={12} />} onClick={reset} disabled={busy}>
              Reset sample data
            </Button>
            <Button size="sm" variant="primary" icon={<Save size={12} />} onClick={saveForm} disabled={busy}>
              {busy ? 'Saving…' : 'Save connections'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

const INPUT = 'mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[12px] outline-none focus:border-emerald-300'

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  )
}

const CAPABILITY_LABEL: Record<CapabilityKey, string> = {
  ...(Object.fromEntries(PERMISSIONS.map((p) => [p.key, p.capability])) as Record<Exclude<CapabilityKey, 'admin'>, string>),
  admin: 'Administer ImpactMesh',
}

const SOURCE_LABEL = {
  assigned: 'assigned by an admin',
  group: 'from your Atlassian group',
  'site-admin': 'as a Jira administrator',
  default: 'the default for people without a role',
}

type Assignment = { accountId: string; role: Persona; name: string | null }

/** Your real access, and (for admins) who holds which role. */
export function AccessPanel() {
  const platform = usePlatform()
  const ctx = platform.context
  const admin = platform.can('admin')
  const toast = useToast()
  const run = useWrite()
  const [roles, setRoles] = useState<Assignment[] | null>(null)
  const [accountId, setAccountId] = useState('')
  const [role, setRole] = useState<Persona>('lead')

  useEffect(() => {
    if (admin) platform.call<Assignment[]>('admin.roles').then(setRoles, () => setRoles([]))
  }, [admin, platform])

  if (!ctx) return null

  const assign = (id: string, r: Persona | null) =>
    run(() => platform.call<Assignment[]>('admin.setRole', { accountId: id, role: r }), {
      failureTitle: 'Role not changed',
      onSuccess: (next) => {
        setRoles(next)
        setAccountId('')
        toast({ tone: 'success', title: r ? 'Role assigned' : 'Role removed', body: 'It applies the next time that person opens ImpactMesh.' })
      },
    })

  return (
    <Card>
      <CardHeader label="Your access" title={`${ctx.displayName} · ${ctx.role === 'viewer' ? 'Viewer' : PERSONAS[ctx.role].label}`} />
      <p className="text-[12.5px] text-slate-600">
        Your role comes {SOURCE_LABEL[ctx.roleSource]}. It is enforced by ImpactMesh’s server: the persona switcher above changes what you see first, not
        what you can do.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ctx.capabilities.map((c) => (
          <Pill key={c} tone={c === 'admin' ? 'violet' : 'healthy'} icon={c === 'admin' ? <ShieldCheck size={10} /> : undefined}>
            {CAPABILITY_LABEL[c]}
          </Pill>
        ))}
      </div>

      {admin && (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <p className="text-xs font-medium text-slate-700">Role assignments</p>
          <p className="text-[11px] text-slate-500">
            An assignment overrides group mappings. Find someone’s account id on their Atlassian profile URL.
          </p>
          <List className="mt-2 text-[12.5px]">
            {(roles ?? []).map((a) => (
              <li key={a.accountId} className="flex items-center gap-2 py-1.5">
                <span className="flex-1 truncate">{a.name ?? <span className="font-mono text-[11px] text-slate-500">{a.accountId}</span>}</span>
                <Pill>{PERSONAS[a.role].label}</Pill>
                <Button size="xs" variant="ghost" icon={<Trash2 size={11} />} onClick={() => assign(a.accountId, null)}>
                  Remove
                </Button>
              </li>
            ))}
            {roles?.length === 0 && <li className="py-1.5 text-[11.5px] text-slate-400">No one has an assigned role yet.</li>}
          </List>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder="Atlassian account id" className={`${INPUT} mt-0 flex-1`} />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Persona)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-[12px]"
              aria-label="Role"
            >
              {PERSONA_ORDER.map((p) => (
                <option key={p} value={p}>
                  {PERSONAS[p].label}
                </option>
              ))}
            </select>
            <Button size="sm" icon={<UserPlus size={12} />} disabled={!accountId.trim()} onClick={() => assign(accountId.trim(), role)}>
              Assign
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

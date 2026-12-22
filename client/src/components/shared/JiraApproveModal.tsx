import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Avatar, Button, DefinitionList, DefinitionRow, Modal, Pill, useToast } from '../ui'
import { createJiraIssue, getPerson, type JiraDraft } from '../../services'
import { usePlatform } from '../../forge/Platform'

/** Human-in-the-loop: previews the exact Jira write-back before anything is created. */
export function JiraApproveModal({
  open,
  onClose,
  draft,
  context,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  draft: JiraDraft | null
  context?: string
  onCreated?: (key: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const platform = usePlatform()
  const allowed = platform.can('jira.write')
  if (!draft) return null
  const assignee = getPerson(draft.assigneeId)

  const confirm = async () => {
    setBusy(true)
    try {
      const created = await createJiraIssue(draft)
      toast({ tone: 'success', title: `${created.key} created in Jira`, body: [draft.summary, ...(created.notes ?? [])].join(' · ') })
      onCreated?.(created.key)
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: 'Could not create the Jira issue', body: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={<ShieldCheck size={17} />}
      title="Approve Jira action"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={confirm}
            disabled={busy || !allowed}
            title={allowed ? undefined : 'Your ImpactMesh role can’t approve Jira write-back.'}
          >
            {busy ? 'Creating…' : 'Confirm & create in Jira'}
          </Button>
        </>
      }
    >
      <p className="text-[12.5px] text-slate-500">
        Nothing is written to Jira until you confirm. ImpactMesh will create exactly this issue{context ? ` for: ${context}` : ''}.
      </p>
      <DefinitionList className="mt-4">
        <DefinitionRow label="Project">
          <span className="font-mono text-slate-800">{draft.project}</span>
        </DefinitionRow>
        <DefinitionRow label="Issue type">
          <Pill tone="info">{draft.issueType}</Pill>
        </DefinitionRow>
        <DefinitionRow label="Summary">
          <span className="font-medium text-slate-800">{draft.summary}</span>
        </DefinitionRow>
        <DefinitionRow label="Assignee">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <Avatar initials={assignee?.initials} teamId={assignee?.teamId} size={20} title={assignee?.name} />
            {assignee?.name ?? 'Unassigned'}
            {platform.forge && assignee && <span className="text-[11px] text-slate-400">· suggested, not auto-assigned</span>}
          </span>
        </DefinitionRow>
        <DefinitionRow label="Links">
          <span className="flex flex-wrap gap-1.5">
            {draft.links.map((l) => (
              <span key={`${l.type}-${l.key}`} className="rounded-md bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                {l.type} <span className="text-blue-500">{l.key}</span>
              </span>
            ))}
          </span>
        </DefinitionRow>
        <DefinitionRow label="Labels">
          <span className="flex flex-wrap gap-1.5">
            {draft.labels.map((l) => (
              <Pill key={l}>{l}</Pill>
            ))}
          </span>
        </DefinitionRow>
      </DefinitionList>
      {!allowed && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          Your ImpactMesh role can’t approve Jira write-back. Ask an ImpactMesh admin for a role that can approve Jira actions (any role except viewer).
        </p>
      )}
      <p className="mt-3 text-[11px] text-slate-400">
        {platform.forge
          ? 'Scope used: write:jira-work · Created in your Jira as you. If this project doesn’t exist on your site, it goes to the default project set in Admin → Connections.'
          : 'Scope used: write:jira-work · Demo mode: the issue is created in mock data only.'}
      </p>
    </Modal>
  )
}

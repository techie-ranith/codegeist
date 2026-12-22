import type { ReactNode } from 'react'
import { Card } from '../../components/ui'

/** Kept in step with docs/marketplace/PRIVACY.md. */
export const PRIVACY_UPDATED = '29 November 2026'

const READS = [
  { source: 'Jira issues', what: 'Summary, status, dates, assignee, parent epic, issue links, changelog', why: 'To build the dependency graph and detect stalls' },
  { source: 'Jira users', what: 'Account id and display name of people referenced by that work', why: 'To label owners and assignees' },
  { source: 'Jira permissions', what: 'Whether you hold the ADMINISTER global permission', why: 'To decide whether you are an app administrator' },
  { source: 'Confluence pages', what: 'Pages in the spaces you nominate that carry the labels you nominate', why: 'To read decision records' },
]

const STORES: [string, string][] = [
  ['Configuration', 'the project keys, space keys, labels, field mappings and thresholds you set.'],
  ['Relationships', 'dependency links the app inferred or you confirmed, with their evidence.'],
  ['Financial inputs', 'the revenue, cost and capacity figures you enter, plus an audit trail of who changed them and when.'],
  ['Rules and thresholds', 'your stall threshold, capacity warning level, and whether unconfirmed inferred links propagate.'],
  ['Reports', 'snapshots of reports you published.'],
  ['Identity labels', 'a map from Atlassian account id to display name for people who have made a change, so activity entries can be attributed.'],
  ['Your saved scenarios', 'simulations you chose to keep, stored under your account id.'],
  [
    'A short-lived cache',
    'your last pull of Jira issues and Confluence pages, stored under your account id and refreshed every five minutes. It holds only what your own Atlassian permissions let you see and is never shown to anyone else.',
  ],
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5 border-t border-slate-200 pt-5">
      <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  )
}

const P = ({ children }: { children: ReactNode }) => <p className="max-w-[70ch] text-[13.5px] leading-relaxed text-slate-600">{children}</p>
const B = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-slate-800">{children}</strong>
const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-slate-100 px-1 py-0.5 text-[12px] text-slate-700">{children}</code>
)

/** Admin → Privacy: the app's privacy policy, readable inside Jira and Confluence. */
export function PrivacyTab() {
  return (
    <Card padded={false} className="space-y-5 p-6">
      <div className="space-y-2">
        <p className="text-[12px] text-slate-500">Last updated {PRIVACY_UPDATED}</p>
        <p className="max-w-[70ch] text-[15px] leading-relaxed text-slate-700">
          ImpactMesh runs entirely on Atlassian's infrastructure as a Forge app. It has no servers, no database and no analytics of its own.{' '}
          <B>No customer data leaves the Atlassian cloud.</B>
        </p>
      </div>

      <Section title="Summary">
        <P>
          This policy explains what ImpactMesh does with your data. The app runs on Atlassian Forge and stores everything in Atlassian-hosted
          storage scoped to your installation. It is eligible for Atlassian's <em>Runs on Atlassian</em> programme, which is Atlassian's own
          attestation that no data leaves the Atlassian cloud.
        </P>
      </Section>

      <Section title="Who is responsible">
        <P>
          You, the Atlassian site administrator, are the data controller. We are a data processor acting only through code that Atlassian hosts and
          executes. Because we operate no infrastructure, we cannot read, copy or export your data, and we have no access to your site unless you
          separately grant it.
        </P>
      </Section>

      <Section title="What the app reads">
        <P>
          ImpactMesh reads only what you configure it to read, limited to the project and space keys you set in <B>Admin → Connections</B>.
        </P>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Source</th>
                <th className="py-2 pr-4 font-medium">What is read</th>
                <th className="py-2 font-medium">Why</th>
              </tr>
            </thead>
            <tbody>
              {READS.map((r) => (
                <tr key={r.source} className="border-b border-slate-100 align-top">
                  <td className="py-2.5 pr-4 font-medium text-slate-800">{r.source}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{r.what}</td>
                  <td className="py-2.5 text-slate-600">{r.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>
          Every read is performed <B>as the signed-in user</B>, using Atlassian's own authorisation. The app can never see anything your own
          Atlassian permissions do not already allow, and it never reads a project or space you have not listed.
        </P>
      </Section>

      <Section title="What the app stores">
        <P>
          Data is stored in Forge Storage, which is hosted by Atlassian, encrypted at rest and scoped to a single installation. One customer's data
          cannot be reached from another's. The app stores:
        </P>
        <ul className="max-w-[70ch] list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-slate-600">
          {STORES.map(([label, text]) => (
            <li key={label}>
              <B>{label}:</B> {text}
            </li>
          ))}
        </ul>
        <P>
          We store no email addresses, passwords, API tokens or payment details. Atlassian account ids are opaque identifiers, not contact
          information.
        </P>
      </Section>

      <Section title="What the app writes">
        <P>Nothing is written to Jira or Confluence without an explicit human action:</P>
        <ul className="max-w-[70ch] list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-slate-600">
          <li>
            A Jira issue is created only when a user with the <Code>jira.write</Code> capability approves a drafted intervention. The Rovo agent can
            draft one but cannot create it.
          </li>
          <li>
            A Confluence page is created only when a user with <Code>reports.publish</Code> publishes a report, into the space you nominated.
          </li>
        </ul>
      </Section>

      <Section title="Artificial intelligence">
        <P>
          ImpactMesh's impact calculations are <B>deterministic arithmetic</B>, not model output. The same inputs always produce the same figures,
          and every figure is shown with the formula that produced it.
        </P>
        <P>
          The optional Rovo agent runs on Atlassian's Rovo platform under Atlassian's own AI terms. It is limited to quoting figures returned by the
          app's actions and is instructed never to compute or estimate a number itself. Your data is not used to train any model of ours; we operate
          none.
        </P>
        <P>
          Relationships the app infers from your data are labelled as inferred and stay unconfirmed until a person reviews them. Any result that
          depends on an unconfirmed inferred link says so.
        </P>
      </Section>

      <Section title="Retention and deletion">
        <P>
          Data is kept for as long as the app is installed. <B>Uninstalling the app deletes the installation's storage</B>, which removes everything
          listed above. Jira issues and Confluence pages the app created are your content and stay on your site; delete them in Jira or Confluence if
          you want them gone.
        </P>
        <P>
          To request deletion while the app stays installed, contact us using the support contact on the ImpactMesh Atlassian Marketplace listing,
          or uninstall and reinstall the app.
        </P>
      </Section>

      <Section title="Sub-processors">
        <P>
          <B>None.</B> Atlassian, as the host of the app, is the only processor.
        </P>
      </Section>

      <Section title="Data residency">
        <P>Forge Storage follows your Atlassian site's data residency configuration. The app holds no data outside it.</P>
      </Section>

      <Section title="Security">
        <P>The security statement is published on the ImpactMesh Atlassian Marketplace listing.</P>
      </Section>

      <Section title="Changes to this policy">
        <P>Material changes to this policy will be announced on the Marketplace listing before they take effect.</P>
      </Section>

      <Section title="Contact">
        <P>For privacy questions or deletion requests, use the support contact on the ImpactMesh Atlassian Marketplace listing.</P>
      </Section>
    </Card>
  )
}

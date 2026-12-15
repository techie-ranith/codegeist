# ImpactMesh — Privacy Policy

_Last updated: 2026-11-29_

This policy explains what ImpactMesh does with your data. The Marketplace
listing must link to a hosted copy of this document at a public URL.

## Summary

ImpactMesh runs entirely on Atlassian's infrastructure as a Forge app. It has no
servers, no database and no analytics of our own. **No customer data leaves the
Atlassian cloud.** The app is verified eligible for Atlassian's *Runs on
Atlassian* programme, which is Atlassian's own attestation of that property.

## Who is responsible

You (the Atlassian site administrator) are the data controller. We are a data
processor acting only through code that Atlassian hosts and executes. Because we
operate no infrastructure, we cannot read, copy or export your data, and we have
no ability to access your site unless you separately grant it.

## What the app reads

ImpactMesh reads only what you configure it to read, bounded by the project and
space keys you set in **Admin → Connections**:

| Source | What is read | Why |
|---|---|---|
| Jira issues | Summary, status, dates, assignee, parent epic, issue links, changelog | To build the dependency graph and detect stalls |
| Jira users | Account id and display name of people referenced by that work | To label owners and assignees |
| Jira permissions | Whether you hold the `ADMINISTER` global permission | To decide if you are an app administrator |
| Confluence pages | Pages in the spaces you nominate carrying the labels you nominate | To read decision records |

Every read is performed **as the signed-in user**, using Atlassian's own
authorisation. The app can never see anything your own Atlassian permissions do
not already allow. It never reads a project or space you have not listed.

## What the app stores

Data is stored in Forge Storage, which is Atlassian-hosted, encrypted at rest,
and scoped to a single installation. One customer's data is not reachable from
another's.

Stored data:

- **Configuration** — the project keys, space keys, labels, field mappings and
  thresholds you set.
- **Relationships** — dependency links the app inferred or you confirmed, with
  their evidence.
- **Financial inputs** — the revenue, cost and capacity figures you enter, plus
  an audit trail of who changed them and when.
- **Rules and thresholds** — your stall threshold, capacity warning level, and
  whether unconfirmed inferred links propagate.
- **Reports** — snapshots of reports you published.
- **Identity labels** — a map of Atlassian account id to display name, for
  people who have made a change, so activity entries can be attributed.
- **Your saved scenarios** — simulations you chose to keep, stored under your
  account id.
- **A short-lived cache** — your last pull of Jira issues and Confluence pages,
  stored under your account id and refreshed every five minutes. It holds only
  what your own Atlassian permissions let you see, and is never shown to anyone else.

We store no email addresses, no passwords, no API tokens and no payment details.
Atlassian account ids are opaque identifiers, not contact information.

## What the app writes

Nothing is written to Jira or Confluence without an explicit human action:

- A Jira issue is created only when a user with the `jira.write` capability
  approves a drafted intervention. The Rovo agent can draft one but is
  structurally unable to create it.
- A Confluence page is created only when a user with `reports.publish` publishes
  a report, into the space you nominated.

## Artificial intelligence

ImpactMesh's impact calculations are **deterministic arithmetic**, not model
output. The same inputs always produce the same figures, and every figure is
shown with the formula that produced it.

The optional Rovo agent runs on Atlassian's Rovo platform under Atlassian's own
AI terms. It is constrained to quote figures returned by the app's actions and is
instructed never to compute or estimate a number itself. Your data is not used to
train any model of ours; we operate none.

Relationships the app infers from your data are labelled as inferred and remain
unconfirmed until a human reviews them. Any result that depends on an unconfirmed
inferred link says so.

## Retention and deletion

Data lives for as long as the app is installed. **Uninstalling the app deletes
the installation's storage**, which removes everything above. Jira issues and
Confluence pages the app created are your content and remain on your site; delete
them in Jira or Confluence if you want them gone.

To request deletion while remaining installed, contact us (see SUPPORT.md) or
uninstall and reinstall.

## Sub-processors

**None.** Atlassian is the sole processor, as the host of the app.

## Data residency

Forge Storage follows your Atlassian site's data residency configuration. The app
holds no data outside it.

## Security

See `SECURITY.md` in this directory for the security statement.

## Changes

Material changes to this policy will be announced on the Marketplace listing
before they take effect.

## Contact

See `SUPPORT.md`.

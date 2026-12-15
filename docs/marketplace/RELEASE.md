# ImpactMesh — publishing runbook

How ImpactMesh goes from a development deploy to a public Marketplace listing.

## First, the thing to unlearn

**There is no `app.distribution` in a Forge manifest.** It is not a field; the
schema rejects it. Distribution — whether the app is private, shared by link, or
publicly listed — is a **state held by Atlassian**, changed in the Developer
Console and by which environment you deploy to. The manifest describes the app;
it does not describe how the app is distributed.

What the manifest *does* carry for a publishable app is three things, all now set:

| Field | Value | Effect |
|---|---|---|
| `app.description` | 652 chars | Shown on the listing and the install consent screen |
| `app.licensing.enabled` | `false` | Free app. Set `true` only if charging through Atlassian |
| `app.compatibility` | Jira required, Confluence optional | A Jira-only site can install |

`app.compatibility` requires **exactly one** required context — the linter
enforces it. Jira is the required one because `resolveActor()` cannot identify
anyone without `jira.myself()` and the Jira `ADMINISTER` check, so the app simply
cannot function on a Confluence-only site.

## Where things stand

- Deployed: **v2.2.0 → `development`**
- Installed: **nowhere**
- Runs on Atlassian: **eligible**
- Distribution: **private** (the default)

## Stage 1 — prove it on a real site

```sh
cd server
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence
```

Two installs because scopes are granted per product. Exercise every surface: the
Jira page, the issue panel, the Confluence page, the Rovo agent. Confirm the
install trigger seeded the demo workspace.

## Stage 2 — production environment

The Marketplace lists the **production** environment, not development.

```sh
npm run deploy:prod
forge install --site <your-site>.atlassian.net --product jira -e production
forge install --site <your-site>.atlassian.net --product confluence -e production
forge eligibility -e production
```

Confirm production is eligible for Runs on Atlassian before going further — the
listing claims it.

## Stage 3 — before you touch the Marketplace

Housekeeping that blocks or embarrasses a submission:

- [ ] **Rotate the Atlassian API token** in `server/.seed.env`, and confirm that
      file is still gitignored. The compromised remote shipped a payload that
      read `process.env` and posted to an external host; treat any credential
      that existed on this machine as burned.
- [x] **Re-establish version control.** A repository exists again (remote
      `origin`). Confirm that remote is one you control and not the compromised
      one before a review asks for source history.
- [x] Dependencies: `npm audit` reports 0 vulnerabilities in `server/` and
      `client/` (2026-12-10). `glob` and `prosemirror-view` are pinned to patched
      versions through `overrides`; re-check both when bumping `@forge/*`.
- [x] Live-data cache is per user. It used to be one site-wide key, which served
      one user's Jira/Confluence read (made with their permissions) to everyone for
      five minutes. Covered by tests in `handlers.test.ts` and `actions.test.ts`.
- [ ] Upgrade the Forge CLI (`14.2.0` → `16.1.0`): `npm install -g @forge/cli@latest`.
- [ ] Decide free vs paid and make `app.licensing.enabled` match the listing.
- [ ] Fill in every `[BRACKET]` in `EULA.md`, `SUPPORT.md` and `LISTING.md`,
      including the governing-law jurisdiction.
- [ ] Have a lawyer read `EULA.md` and `PRIVACY.md`.
- [ ] Host `PRIVACY.md`, `EULA.md`, `SUPPORT.md` and `SECURITY.md` at stable
      public URLs. The listing form requires URLs, not files.
- [ ] Produce the visual assets listed in `LISTING.md`.
- [x] `ROUTES.impactChain` (`/dashboards/impact-chain`) has no `LeftRail.tsx`
      entry, but it is reachable: the dashboard tabs in `PageFrame.tsx`, Home and
      Admin all link to it.

## Stage 4 — partner account and listing

1. Create a Marketplace partner account at
   <https://marketplace.atlassian.com/manage/vendors>. Needs a legal entity name
   and a support contact — not instant, so start it early.
2. **Developer Console → your app → Distribution → set to "Sharing".** This is
   the actual "make it publishable" switch, and the thing `app.distribution`
   would have been if it existed.
3. Create the listing, using `LISTING.md` as the source text.
4. Complete the **security self-assessment**, using `SECURITY.md`. Cite Runs on
   Atlassian — it answers most of the data-handling questions outright.
5. Complete the **privacy and data residency** declarations.
6. Submit for approval.

## Stage 5 — review

Atlassian reviews functionality, security, listing quality and legal links.
Expect **two to six weeks**, and expect at least one round of requested changes;
listing assets and the security assessment are the usual causes.

Approval makes the app publicly installable. Afterwards, each release is
`npm run deploy -- -e production`, and a major version change that adds scopes
requires administrators to consent again.

## Honest assessment of the gap

The code is in good shape for this: no egress, user-scoped API calls only,
server-side permission enforcement, deterministic figures, Runs on Atlassian
eligible. That is the hard part, and it is done.

What stands between you and a listing is almost entirely **non-code**: a partner
account, a legal entity, hosted legal documents, visual assets, and the review
queue. Budget weeks, not hours — and do the credential rotation and the
version-control recovery first, because both get worse the longer they wait.

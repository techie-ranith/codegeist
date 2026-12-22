# ImpactMesh — Forge app

The Forge backend for ImpactMesh. The UI is the React app in `../client`, built into
`static/app` as a Custom UI resource. Resolvers and Rovo actions live in `src/`.

## First deploy

```sh
cd server
npm install && npm --prefix ../client install
forge register            # replaces app.id in manifest.yml; accept the terms yourself
npm run deploy            # build UI → typecheck → tests → manifest check → forge lint → forge deploy
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence
```

Open **Apps → ImpactMesh** in Jira. The first load seeds the demo workspace.

Then, as a Jira administrator, go to **Admin → Connections** in the app and set:

- **Report space** — the Confluence space key that “Publish to Confluence” writes to.
- **Default Jira project** — where approved interventions are created. The demo's
  drafts name projects like `PLAT` that won't exist on your site.

Live mode (real issues and decision pages instead of the demo data) is on the same tab:
fill in the projects, press **Test connections**, then **Save & switch to live data**.
If the live read later fails (a renamed project, lost access), the app opens on the demo
data with a banner saying why, and writes are refused until it works again, so an admin
can always reach Connections to fix it. Decisions read from Confluence start at $0 a day;
a CFO sets the value, and how it was worked out, on the decision's page.

## Production

```sh
npm run deploy:prod       # same gate as `deploy` (build, typecheck, tests, manifest check, lint), then production
forge install -e production --site <your-site>.atlassian.net --product jira
forge install -e production --site <your-site>.atlassian.net --product confluence
forge logs -e production  # resolver and Rovo action errors, tagged [impactmesh]
```

Only the first install per site and product needs `forge install`. Later deploys
upgrade installed sites automatically, unless a release adds scopes, in which case
site admins must approve the upgrade. The full Marketplace path is in
`../docs/marketplace/RELEASE.md`.

## Seeding a site for live mode

`scripts/seed-atlassian.mjs` writes the demo workspace into real Jira and Confluence
(data in `scripts/atlassian-seed.data.mjs`): the New Year Sale story, as project `SALE`
with 3 epics, 8 tasks, "Blocks" links and statuses, plus a Confluence space holding the 3
decision records (label `decision`) and a parent page for reports. It runs on your
machine with your own Atlassian API token, not inside Forge. Put the token in
`server/.seed.env`, which is gitignored:

```sh
ATLASSIAN_SITE=https://your-site.atlassian.net
ATLASSIAN_EMAIL=you@example.com
ATLASSIAN_API_TOKEN=...   # https://id.atlassian.com/manage-profile/security/api-tokens
```

```sh
npm run seed:atlassian -- --dry-run   # show the plan, change nothing
npm run seed:atlassian                # seed; prints the Admin → Connections settings
npm run seed:atlassian -- --clean --yes
```

- Creating projects needs Jira admin. To seed into projects that already exist, pass
  `--project=SALE=YOURKEY`.
- Jira picks issue numbers itself. The script creates and deletes placeholder issues
  to fill the gaps, so the keys match the demo (`SALE-5` is “Update sale prices in the online store”).
  Live mode then attaches those issues to the demo's curated epics and
  relationships. That only works if a project's issue counter hasn't already passed
  the demo numbers. `--no-pad` turns it off.
- Dates move so the demo's "today" becomes the real today (`--no-shift` keeps them).
  The status history is real, so every issue starts with 0 days in its status, and
  decision pages count as stalled only once they really go 14 days without an edit.
- Persona assignees (Sara, Dev, …) become you unless `--people=people.json` maps them
  to account ids.
- Re-running skips anything that already exists. Everything is labelled
  `impactmesh-seed`, which is how `--clean` finds it.

## Developing

```sh
npm --prefix ../client run dev:forge   # Vite in Forge mode on :5173
npm run tunnel                         # in another terminal; needs Docker
```

`npm test` runs the resolver tests against in-memory fakes of Forge Storage, Jira
and Confluence. `npm run check` validates the manifest wiring offline.

## How it fits together

- **One engine, run in two places.** `scripts/sync-shared.mjs` copies the pure
  domain core (impact engine, fixtures, service layer) from `../client/src` into
  `src/shared/` (gitignored) before every build, test and deploy. The resolvers run
  the same functions the UI runs, so a Rovo answer, a published Confluence page and
  the screen always show the same figure. Edit those files in `client/`, never here.
- **Reads stay in the browser.** The UI loads the whole workspace once (`boot`)
  and computes everything locally, which keeps the simulator slider instant.
- **Writes go through resolvers** that check the caller's role, run the shared
  mutation, persist only what changed, and return it as a patch.
- **Roles** come from Admin → Personas (assignments), Atlassian group mappings, or
  Jira admin rights; everyone else is a read-only viewer. The matrix is
  `PERMISSIONS` in `client/src/state/personas.ts`.
- **Storage** is Forge KVS. Audit trails and published-report snapshots get their
  own keys so nothing nears the 240 KiB per-value limit; activity is capped at 200.

## Not built yet

- Notifications and the weekly digest (their toggles are disabled in Rules).
- The Confluence byline item on decision pages.

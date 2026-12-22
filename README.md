# ImpactMesh

**Know what a slip costs before you approve it.**

ImpactMesh is an Atlassian Forge app. It combines the dependencies already in Jira
and the decisions already in Confluence into one impact graph. It then works out
what a delay costs. Ask what breaks if an epic slips two weeks. You get the
downstream items, the teams affected, the slack that absorbs part of the slip, and
the cost of the delay. Each figure is shown with the formula that produced it.

- **Simulator.** Choose a target and a number of days, and see how the delay
  spreads and what it costs.
- **Impact map.** Shows Jira issue links, epics and Confluence decision records as
  one graph. Dependencies that were never recorded are proposed as *inferred* and
  wait for a person to confirm them.
- **Stalled decisions.** Approved decisions with no recent owner update appear
  with the value they are holding up.
- **Interventions.** Compares the options for recovering time side by side: days
  recovered, cost, exposure avoided and risk. An option you approve is written
  back to Jira as an issue.
- **Rovo agent.** *ImpactMesh Impact Analyst* answers questions in chat with the
  same deterministic engine, so the number in chat matches the number in the app.
- **Jira issue panel.** A compact impact view on every issue.

The app comes with a demo workspace, so it can be explored without connecting any
real projects.

---

## Install it on your Atlassian site

You need to be a **site admin** of an Atlassian Cloud site that has Jira.
Confluence is optional.

1. Open the installation link you were given, choose your site, choose
   **Jira**, and approve the permissions.
2. To use Confluence features too, open the same link again and choose
   **Confluence**.
3. In Jira, open **Apps → ImpactMesh**. The app opens on a sample workspace,
   and a banner across the top says so.
4. When you're ready for your own data, a Jira admin clicks **Connect your
   data** in that banner, which opens **Admin → Connections**. There:
   - Enter the **Jira projects** to read. This is required.
   - Optionally, enter the Confluence **decision spaces**.
   - Enter a **report space** for *Publish to Confluence*, and a **default Jira
     project** for approved interventions.
   - Press **Test connections**. It checks each setting against your site
     without saving anything.
   - Press **Save & switch to live data**. **Back to sample data** switches
     back at any time.
5. Decisions read from Confluence start at $0 a day. Someone with the CFO role
   opens each stalled decision and enters what a day of delay is worth, and how
   that figure was worked out.

ImpactMesh runs entirely on Atlassian infrastructure and is eligible for *Runs on
Atlassian*. It makes no outside network calls. It reads Jira and Confluence as the
signed-in user, so no one sees more than their own Atlassian permissions allow. It
writes only after a user with the right role approves an action.

---

## Run it yourself (developers)

### Prerequisites

- Node.js 22 or 24, the versions the Forge CLI supports (the app runs on `nodejs22.x`)
- Forge CLI: `npm install -g @forge/cli`, then `forge login`
- An Atlassian Cloud developer site: <https://go.atlassian.com/cloud-dev>
- Docker, only for `forge tunnel`

### Try the UI with no Atlassian account

The React app also runs on its own with the bundled demo data:

```sh
cd client
npm install
npm run dev          # http://localhost:5173
```

### Deploy your own copy to Forge

```sh
cd server
npm install && npm --prefix ../client install
forge register       # creates your own app and writes its id into manifest.yml
npm run deploy       # build UI → typecheck → tests → manifest check → lint → deploy
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence
```

Install Jira first. The app is cross-product: Jira is required and Confluence is
optional. Later deploys update installed sites automatically. The exception is a
release that adds permission scopes, which site admins must approve.

For a production deploy, run `npm run deploy:prod` and add `-e production` to
`forge install`.

### Day-to-day development

```sh
npm --prefix ../client run dev:forge   # Vite in Forge mode on :5173
npm run tunnel                         # in server/, in a second terminal
```

| Command (in `server/`) | What it does |
|---|---|
| `npm test` | Resolver and engine tests against in-memory fakes of Forge Storage, Jira and Confluence |
| `npm run typecheck` | Type-checks the backend |
| `npm run check` | Checks the manifest wiring offline |
| `npm run seed:atlassian` | Writes the demo story into real Jira and Confluence for live mode |
| `forge logs` | Resolver and Rovo action errors, tagged `[impactmesh]` |

`cd client && npm test` runs the UI and engine tests.

Seeding a site, live mode, and how the parts fit together are covered in
[server/README.md](server/README.md).

---

## Repository layout

```
client/   React + Vite UI (Custom UI resource), impact engine, demo data
  src/lib/        deterministic impact engine (graph, impact, …)
  src/services/   service layer shared with the backend
  src/data/       demo workspace fixtures
  src/forge/      Forge bridge and the Jira issue panel
server/   Forge app: manifest.yml, resolvers, Rovo actions, storage
  src/            resolvers (handlers.ts), Rovo actions (actions.ts), auth, storage
  scripts/        shared-code sync, manifest check, Atlassian seeding
  test/           backend tests
docs/marketplace/ listing copy, privacy, EULA, security, release runbook
tools/            vitest launcher (fixes Windows path-casing issues)
```

**One engine runs in two places.** Before every build, test and deploy,
`server/scripts/sync-shared.mjs` copies the pure domain core from `client/src`
into `server/src/shared/`, which is gitignored. The UI, the resolvers and the Rovo
agent therefore always compute the same figures. Edit that code in `client/`,
never in `server/src/shared/`.

---

## Roles

A user's role comes from an assignment under **Admin → Personas**, from an
Atlassian group mapping, or from Jira admin rights. The roles are CEO, CFO, CTO,
PMO and Team Lead. Anyone without a role is a read-only viewer. The full
permission matrix is `PERMISSIONS` in
[client/src/state/personas.ts](client/src/state/personas.ts).

---

## Status

Distributed privately through an installation link. The app is not yet listed
on the Atlassian Marketplace. [docs/marketplace/RELEASE.md](docs/marketplace/RELEASE.md)
describes the path to a listing.

Not built yet: notifications and the weekly digest, and the Confluence byline
item.

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE). This repository is not
open source. Viewing the code grants no right to copy, modify or distribute it.

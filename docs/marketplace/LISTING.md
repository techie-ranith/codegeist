# ImpactMesh — Marketplace listing copy

Draft text for the listing form at
<https://marketplace.atlassian.com/manage/apps>. Nothing here is read by the
build; it exists so the listing is written once and reviewed, rather than typed
into a web form under time pressure.

Placeholders in `[BRACKETS]` must be filled before submission.

---

## Identity

| Field | Value |
|---|---|
| App name | ImpactMesh |
| Partner name | `[PARTNER / COMPANY NAME]` |
| Tagline (≤ 80 chars) | Know what a slip costs before you approve it |
| Categories | Project management · Reports & analytics |
| Products | Jira (required) · Confluence (optional) · Rovo |
| Hosting | Cloud (Forge) |
| Pricing | Free |
| App key / ARI | `ari:cloud:ecosystem::app/97302ad5-8c65-4ec9-8130-d1ff61c433aa` |

## Summary (≤ 160 chars)

> Turn Jira dependencies and Confluence decisions into one impact graph, and put
> a defensible number on delay.

## Description

Your dependencies are already in Jira. Your decisions are already in Confluence.
What is missing is the number: when an epic slips two weeks, what breaks, who is
affected, and what does it cost?

ImpactMesh builds one impact graph across both products and answers that
question.

**See the whole chain.** Issue links, epic structure and decision records become
a single map. Where a real dependency exists but was never recorded, ImpactMesh
proposes it, labels it as inferred, and waits for a human to confirm or reject it.

**Simulate a delay.** Pick a target and a number of days. Get the downstream
items that move, the teams affected, the slack that absorbs part of the slip, and
the exposure — each figure shown with the formula that produced it. The arithmetic
is deterministic: the same inputs always give the same answer, and anyone can
check it.

**Catch stalled decisions.** Approved decisions with no owner update past your
threshold surface with the value they are deferring and a link to the page.

**Compare the ways out.** Escalate, add an engineer, descope — each costed side by
side with days recovered, cost, exposure avoided and risk. Approve one and
ImpactMesh writes it back to Jira as an issue.

**Ask in plain language.** The bundled Rovo agent answers questions like "what
breaks if Auth Session Rewrite slips two weeks?" using the same engine. It is
constrained to quote the engine's figures rather than produce its own, so the
number in chat is the number in the app.

**Try it before connecting anything.** ImpactMesh installs with a complete demo
workspace. Explore the full product on sample data, then point it at your own
projects and spaces when you are ready.

## Highlights

1. **A number you can defend** — every figure carries its formula.
2. **Jira and Confluence in one graph** — dependencies and decisions together.
3. **Nothing written without approval** — drafts are drafts until a human says so.
4. **Your data never leaves Atlassian** — eligible for Runs on Atlassian.

## Permissions notice

ImpactMesh reads only the Jira projects and Confluence spaces an administrator
configures, always as the signed-in user, so it can never show anyone more than
their own Atlassian permissions already allow. It writes only when a user with
the right role approves a specific action.

## Links

| Field | URL |
|---|---|
| Privacy policy | `[HOSTED URL for PRIVACY.md]` |
| Terms / EULA | `[HOSTED URL for EULA.md]` |
| Support | `[HOSTED URL for SUPPORT.md]` |
| Documentation | `[HOSTED URL]` |
| Security statement | `[HOSTED URL for SECURITY.md]` |
| Privacy & security tab | Complete in the console; cite Runs on Atlassian |

## Visual assets to produce

Atlassian rejects listings with missing or low-quality assets, and this is usually
the longest-lead item. Required:

- **App logo** — 144×144 PNG, transparent background. Derive from
  `client/public/favicon.svg`.
- **Partner logo** — 144×144 PNG.
- **Banner** — 1120×548 PNG.
- **Screenshots** — 3 to 5, 1840×1000 PNG, each with a one-line caption.

Suggested screenshots, in order:

1. **Simulator** mid-result — the headline figure with its formula visible. This
   is the whole pitch in one image.
2. **Impact map** — the graph, with an inferred link flagged for review.
3. **Decisions** — stalled decisions with deferred value.
4. **Interventions** — the costed options side by side.
5. **Rovo agent** — a chat answer quoting a figure.

Use the demo workspace for every screenshot. Never a real customer site.

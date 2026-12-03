# ImpactMesh — Support

The Marketplace listing requires a support contact and a support URL. Fill in the
placeholders below before submitting, then host a copy at a public URL.

## Contact

| Purpose | Address |
|---|---|
| Support | `[SUPPORT EMAIL — fill in]` |
| Security reports | `[SECURITY EMAIL — fill in]` |
| Support site | `[SUPPORT URL — fill in]` |

> Use a role address (`support@…`, `security@…`), not a personal one. Atlassian
> publishes these on the listing, and a personal address cannot be handed over.

## Scope and hours

- Business days, `[TIMEZONE]`, target first response within `[N]` business days.
- Free app: best-effort support, no contractual response time.

## Before contacting support

Most reports resolve faster with these included:

1. **Which surface** — Jira page, Jira issue panel, Confluence page, or the Rovo
   agent.
2. **Mode** — demo or live (shown in Admin → Connections).
3. **Your role in the app** and how it was assigned — the app shows this; it is
   the first thing to check for a "button missing" or "permission denied" report.
4. **The exact error text.** Errors are deliberately specific.
5. **Site and app version**, from the Marketplace "Manage apps" screen.

## Common issues

**"ImpactMesh needs a signed-in Atlassian user for this."**
The request reached the app without an authenticated account. Usually a stale
iframe — reload the page.

**"You need permission to …; a viewer doesn't have it."**
Working as designed. An app administrator assigns roles in Admin → Roles.

**Decisions section is empty.**
Either Confluence is not installed (ImpactMesh installs separately per product),
or no space keys and labels are configured in Admin → Connections.

**"Live mode needs at least one Jira project."**
Add project keys in Admin → Connections, or switch back to demo mode.

**Figures look wrong.**
Every figure is displayed with its formula. Check the inputs in the formula first
— they come from your financial profiles and your Jira data. If a result depends
on an AI-inferred relationship, the app says so; confirming or rejecting that
link in the app changes the result.

**A report will not publish.**
Needs the `reports.publish` capability, a configured report space, and Confluence
installed with `write:confluence-content` granted.

## Reporting a security issue

Email the security address above. Please do not open a public issue. Include the
affected surface, reproduction steps, and what you were able to access. Expect
acknowledgement within `[N]` business days.

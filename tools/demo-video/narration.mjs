/**
 * The demo video's narration, one entry per spoken line. `id` ties a line to the
 * capture script (record.mjs), which performs that line's actions while it plays.
 * Numbers are written as words where the voice would otherwise read them oddly.
 */
export const VOICE = 'en-US-AndrewNeural'
export const RATE = '+4%'

export const CHAPTERS = {
  intro: '',
  overview: '01 · Overview',
  recommend: '02 · Recommendation',
  analysis: '03 · Analysis',
  decisions: '04 · Decisions',
  map: '05 · Impact map',
  agent: '06 · Impact Analyst',
  trust: '07 · Built on Forge',
  outro: '',
}

export const LINES = [
  // Cold open
  { id: 'intro-1', chapter: 'intro', text: 'An epic slips two weeks. What breaks? Who is affected? And what does it actually cost?' },
  { id: 'intro-2', chapter: 'intro', text: 'In most companies, nobody can answer that. The dependencies are in Jira. The decisions are in Confluence. The number is nowhere.' },
  { id: 'intro-3', chapter: 'intro', text: 'ImpactMesh puts a number on delay. Built on Atlassian Forge, right inside Jira, Confluence and Rovo.' },

  // Overview
  { id: 'ov-1', chapter: 'overview', text: 'This is the Overview. It opens with one number: three hundred and seventy-three thousand dollars of planned value at risk.' },
  { id: 'ov-2', chapter: 'overview', text: 'And it is never a black box. Every figure carries the formula that produced it.' },
  { id: 'ov-3', chapter: 'overview', text: "The biggest single cause: a blocked task to update the store's sale prices, waiting on a decision in Confluence that hasn't moved in twenty-one days." },
  { id: 'ov-4', chapter: 'overview', text: 'Around it, the signals a leader actually needs. Stalled decisions, blocked critical-path work, and teams over capacity.' },

  // Recommendation
  { id: 'rec-1', chapter: 'recommend', text: 'ImpactMesh does not stop at the problem. It recommends the fix. Escalate the decision to its owner: twenty of thirty days won back, and two hundred and four thousand dollars saved, at no cost.' },
  { id: 'rec-2', chapter: 'recommend', text: 'Approve it, and ImpactMesh drafts the Jira issue for you. Nothing is written to Jira until a person confirms.' },

  // Analysis
  { id: 'an-1', chapter: 'analysis', text: 'Analysis brings decisions, dependencies, what-if and the value chain together on one page.' },
  { id: 'an-2', chapter: 'analysis', text: 'Ask what happens if the sale prices are thirty days late. ImpactMesh walks the dependency graph, finds everything that slips, subtracts the slack that absorbs it, and prices the delay.' },
  { id: 'an-3', chapter: 'analysis', text: 'Same inputs, same answer, every time. It is deterministic, so you can defend the number in any meeting.' },
  { id: 'an-4', chapter: 'analysis', text: 'Then it costs your ways out, side by side: days recovered, cost, and exposure avoided.' },
  { id: 'an-5', chapter: 'analysis', text: 'Dependencies shows what blocks what across teams, with the critical path called out.' },

  // Decisions and value chain
  { id: 'dec-1', chapter: 'decisions', text: 'Decisions come straight from Confluence. This one was approved, then stalled, and it is holding back sixty-seven thousand dollars.' },
  { id: 'dec-2', chapter: 'decisions', text: 'Finance sets what a day of delay is worth, with the reasoning written beside it. Change it, and every figure in the product follows.' },
  { id: 'dec-3', chapter: 'decisions', text: 'And the value chain shows how every task rolls up into the goals, and the revenue, it protects.' },

  // Map and search
  { id: 'map-1', chapter: 'map', text: 'The impact map is your whole organisation in one picture. Strategy, decisions, projects, teams and revenue, and how they connect.' },
  { id: 'map-2', chapter: 'map', text: 'Search reaches every goal, decision, Jira issue and person, and opens it with its connections.' },

  // Agent
  { id: 'ag-1', chapter: 'agent', text: "And when you'd rather just ask, the Impact Analyst is one click away. In Rovo, too." },
  { id: 'ag-2', chapter: 'agent', text: 'It answers with the engine’s own figures. It never invents a number, so what you read in chat is exactly what you see on screen.' },

  // Trust
  { id: 'tr-1', chapter: 'trust', text: 'Under the hood, ImpactMesh runs entirely on Atlassian. It is eligible for Runs on Atlassian, with no data leaving the platform.' },
  { id: 'tr-2', chapter: 'trust', text: 'It reads Jira and Confluence as the signed-in user, so no one sees more than they already can. And it writes only after a human approves.' },
  { id: 'tr-3', chapter: 'trust', text: 'It installs with a complete sample workspace, and connects to your own projects in one step, with a built-in connection test.' },

  // Outro
  { id: 'outro-1', chapter: 'outro', text: 'ImpactMesh. Know what a slip costs, before you approve it.' },
]

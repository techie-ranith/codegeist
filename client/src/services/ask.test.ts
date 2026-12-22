import { describe, expect, it } from 'vitest'
import { SUGGESTED_PROMPTS, answerPrompt } from './explain'

const REFUSAL = /couldn’t match that/

describe('Ask understands free-form questions, not only the suggested prompts', () => {
  it('answers the three suggested prompts', () => {
    expect(SUGGESTED_PROMPTS).toEqual(['Why might the sale start late?', 'What does each day of delay cost?', 'What should we do first?'])

    const why = answerPrompt(SUGGESTED_PROMPTS[0]).paragraphs.join(' ')
    expect(why).toMatch(/SALE-5 “Update sale prices in the online store”/)
    expect(why).toMatch(/waiting on DEC-01 .* Leo Martin hasn’t posted an update in 21 days/)

    const perDay = answerPrompt(SUGGESTED_PROMPTS[1])
    expect(perDay.paragraphs[0]).toBe('Each day SALE-5 “Update sale prices in the online store” is late costs $10,200, from the business’s own inputs:')
    expect(perDay.paragraphs.join(' ')).toMatch(/\$10,000 × 30% margin ≈ \$3,000/)
    expect(perDay.paragraphs.join(' ')).toMatch(/1 day × \$200\/day = \$200/)

    const first = answerPrompt(SUGGESTED_PROMPTS[2]).paragraphs.join(' ')
    expect(first).toMatch(/Recommended: Escalate DEC-01 to Leo Martin/)
  })

  it('gives the overall picture and the recommendation for status questions', () => {
    for (const q of ['How are we doing?', 'Give me a summary', 'What should I focus on this week?', 'What is our biggest risk?']) {
      const a = answerPrompt(q)
      expect(a.paragraphs.join(' '), q).toMatch(/\$373K of planned value is at risk/)
      expect(a.paragraphs.join(' '), q).toMatch(/Recommended: /)
      expect(a.paragraphs.join(' '), q).not.toMatch(REFUSAL)
    }
  })

  it('answers about a person', () => {
    const a = answerPrompt('What is Leo responsible for?')
    expect(a.paragraphs[0]).toMatch(/^Leo Martin .* owns 2 decisions/)
    expect(a.list?.some((i) => i.label.startsWith('DEC-01'))).toBe(true)
  })

  it('answers which decisions are stalling', () => {
    expect(answerPrompt('Which decisions are stalling?').paragraphs[0]).toMatch(/1 approved decision has had no owner update for 14\+ days/)
  })

  it('answers what is blocked', () => {
    const a = answerPrompt('what is stuck right now?')
    expect(a.paragraphs[0]).toMatch(/critical-path item/)
    expect(a.list?.length).toBeGreaterThan(0)
  })

  it('lists goals', () => {
    const a = answerPrompt('Show me our goals')
    expect(a.list?.map((g) => g.label)).toEqual([
      'Start the New Year Sale on 1 Jan 2027',
      'Earn $300,000 in extra sales in January',
      'Have sale stock ready by 30 Dec 2026',
    ])
  })

  it('still simulates a named ticket, with the days asked for', () => {
    expect(answerPrompt('what if SALE-6 slips 3 days').sim).toMatchObject({ targetId: 'SALE-6', days: 3 })
  })

})

describe('Ask holds a conversation', () => {
  it('greets, thanks and explains itself without dumping the brief', () => {
    for (const q of ['hello there', 'Hi!', 'hey', 'thanks', 'what can you do?']) {
      const a = answerPrompt(q)
      expect(a.kind, q).toBe('chat')
      expect(a.paragraphs.join(' '), q).not.toMatch(/of planned value is at risk/)
      expect(a.paragraphs.join(' '), q).not.toMatch(REFUSAL)
      expect(a.suggestions?.length, q).toBeGreaterThan(0)
    }
    expect(answerPrompt('hello there').paragraphs[0]).toMatch(/^Hi! I’m the Impact Analyst/)
  })

  it('answers the question after a greeting', () => {
    expect(answerPrompt('Hi, what if SALE-6 slips 3 days?').sim).toMatchObject({ targetId: 'SALE-6', days: 3 })
  })

  it('asks a clarifying question instead of answering something else', () => {
    const a = answerPrompt('tell me about the purple elephant')
    expect(a.kind).toBe('chat')
    expect(a.paragraphs[0]).toMatch(/^I’m not sure what you mean by “tell me about the purple elephant”\. Which ticket, decision, project or person/)
    expect(a.sim).toBeUndefined()
  })

  it('keeps the subject for follow-ups', () => {
    const first = answerPrompt('what if SALE-6 slips 3 days')
    expect(first.focus).toEqual({ targetId: 'SALE-6', days: 3 })
    expect(first.suggestions).toContain('What should we do about it?')

    expect(answerPrompt('what about 2 weeks?', first.focus).sim).toMatchObject({ targetId: 'SALE-6', days: 14 })
    expect(answerPrompt('and a month?', first.focus).sim).toMatchObject({ targetId: 'SALE-6', days: 30 })

    const owner = answerPrompt('Who owns it?', first.focus)
    expect(owner.paragraphs[0]).toMatch(/^SALE-6 “.+” is owned by /)
    expect(owner.focus?.targetId).toBe('SALE-6')

    const fix = answerPrompt('What should we do about it?', first.focus)
    expect(fix.focus).toEqual({ targetId: 'SALE-6', days: 3 })
    expect(fix.paragraphs[0]).toMatch(/^For a 3-day slip of SALE-6 /)
  })

  it('follows up on the brief’s recommendation and on a person', () => {
    const brief = answerPrompt('What should we do first?')
    expect(brief.focus?.targetId).toBeTruthy()
    expect(answerPrompt('What does each day of it cost?', brief.focus).sim?.days).toBe(1)

    const leo = answerPrompt('What is Leo responsible for?')
    expect(answerPrompt('what is he blocked on?', leo.focus).paragraphs[0]).toMatch(/^Leo Martin /)
  })

  it('ignores a focus that names nothing in the workspace', () => {
    const a = answerPrompt('what about 3 days?', { targetId: 'NOPE-1', days: 9999 })
    expect(a.sim).toBeUndefined()
  })

  it('a one-word status question is not a follow-up', () => {
    const first = answerPrompt('what if SALE-6 slips 3 days')
    expect(answerPrompt('Status?', first.focus).paragraphs.join(' ')).toMatch(/of planned value is at risk/)
  })

  it('attaches the components each answer should render', () => {
    const types = (q: string, f?: Parameters<typeof answerPrompt>[1]) => answerPrompt(q, f).blocks?.map((b) => b.type)
    expect(types('hi')).toEqual([])
    expect(types('How are we doing?')).toEqual(['figure', 'options', 'goals'])
    expect(types('what if SALE-6 slips 3 days')).toEqual(['impact'])
    expect(types('What should we do about it?', { targetId: 'SALE-6', days: 3 })).toEqual(['options'])
    expect(types('What is Leo responsible for?')).toEqual(['person', 'list'])
    expect(types('Show me our goals')).toEqual(['goals'])
    expect(types('What does each day of delay cost?')).toEqual(['figure'])

    const brief = answerPrompt('How are we doing?').blocks!
    const figure = brief.find((b) => b.type === 'figure')
    expect(figure?.type === 'figure' && figure.calculations.length).toBeGreaterThan(0)
    const options = answerPrompt('What should we do about it?', { targetId: 'SALE-6', days: 3 }).blocks![0]
    expect(options.type === 'options' && options.items.filter((i) => i.recommended)).toHaveLength(1)
  })

  it('a new topic is not mistaken for a follow-up', () => {
    const first = answerPrompt('what if SALE-6 slips 3 days')
    expect(answerPrompt('Which decisions are stalling and who owns them?', first.focus).paragraphs[0]).toMatch(/approved decision/)
  })
})

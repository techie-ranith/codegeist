import { describe, expect, it } from 'vitest'
import { SUGGESTED_PROMPTS, answerPrompt } from './explain'

const REFUSAL = /couldn’t match that/

describe('Ask understands free-form questions, not only the suggested prompts', () => {
  it('still answers every suggested prompt the way it did', () => {
    expect(answerPrompt(SUGGESTED_PROMPTS[0]).sim).toMatchObject({ targetId: 'e-auth', days: 14 })
    expect(answerPrompt(SUGGESTED_PROMPTS[1]).paragraphs[0]).toMatch(/approved decisions have had no owner update/)
    expect(answerPrompt(SUGGESTED_PROMPTS[2]).sim?.targetId).toBe('e-bill')
    expect(answerPrompt(SUGGESTED_PROMPTS[3]).sim).toMatchObject({ targetId: 'e-erp-core', days: 15 })
    expect(answerPrompt(SUGGESTED_PROMPTS[4]).list?.[0].label).toMatch(/team$/)
  })

  it('gives the overall picture and the recommendation for status questions', () => {
    for (const q of ['How are we doing?', 'Give me a summary', 'What should I focus on this week?', 'What is our biggest risk?']) {
      const a = answerPrompt(q)
      expect(a.paragraphs.join(' '), q).toMatch(/\$3\.4M of planned value is at risk/)
      expect(a.paragraphs.join(' '), q).toMatch(/Recommended: /)
      expect(a.paragraphs.join(' '), q).not.toMatch(REFUSAL)
    }
  })

  it('answers about a person', () => {
    const a = answerPrompt('What is Sam responsible for?')
    expect(a.paragraphs[0]).toMatch(/^Sam Adeyemi .* owns \d+ decision/)
    expect(a.list?.some((i) => i.label.startsWith('DEC-07'))).toBe(true)
  })

  it('does not mistake the word "dev" for Dev Patel', () => {
    expect(answerPrompt('how is the dev team doing?').paragraphs[0]).not.toMatch(/^Dev Patel/)
    expect(answerPrompt('what is Dev Patel working on?').paragraphs[0]).toMatch(/^Dev Patel/)
  })

  it('answers what is blocked', () => {
    const a = answerPrompt('what is stuck right now?')
    expect(a.paragraphs[0]).toMatch(/critical-path item/)
    expect(a.list?.length).toBeGreaterThan(0)
  })

  it('lists goals', () => {
    const a = answerPrompt('Show me our goals')
    expect(a.list?.map((g) => g.label)).toEqual(['Cut operating cost 20%', 'Grow digital revenue $5M', 'Launch new onboarding experience'])
  })

  it('still simulates a named ticket, with the days asked for', () => {
    expect(answerPrompt('what if PLAT-101 slips 10 days').sim).toMatchObject({ targetId: 'PLAT-101', days: 10 })
  })

  it('never refuses: anything else gets the overall picture with a hint', () => {
    const a = answerPrompt('hello there')
    expect(a.paragraphs[0]).toMatch(REFUSAL)
    expect(a.paragraphs[1]).toMatch(/of planned value is at risk/)
  })
})

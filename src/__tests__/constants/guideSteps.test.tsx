import { getGuideSteps } from '@/constants/guideSteps'

// CardTastic's copy rules for How to Play cards: Title Case titles, bodies that fit two lines on the
// narrowest card (264pt of 14pt text), and never tap or click, so one set is right on every device.
const MAX_BODY = 75

describe("the pack's How to Play cards", () => {
  it('teaches the four games, the packs and playing together', () => {
    expect(getGuideSteps({ touch: true }).map(({ title }) => title)).toEqual(['Four Games', 'Your Packs', 'Play Together'])
  })

  it.each(getGuideSteps({ touch: true }))('keeps "$title" short, with art, and the same on any device', ({ title, body, art }) => {
    expect(title).toMatch(/^([A-Z][a-z]*)( [A-Z][a-z]*)*$/)
    expect(body.length).toBeLessThanOrEqual(MAX_BODY)
    expect(body).not.toMatch(/\b(tap|click)/i)
    expect(art).toBeTruthy()
  })

  it('is the same at a computer', () => {
    const strip = (steps: ReturnType<typeof getGuideSteps>) => steps.map(({ title, body }) => ({ title, body }))
    expect(strip(getGuideSteps({ touch: false }))).toEqual(strip(getGuideSteps({ touch: true })))
  })
})

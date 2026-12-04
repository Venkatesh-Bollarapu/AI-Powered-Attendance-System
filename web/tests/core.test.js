import { describe, it, expect } from 'vitest'
import { brightness, gammaAdjust, noise, planVariant, OPS } from '../src/lib/augment.js'
import { today, fmt, minutesToSec, hm } from '../src/lib/attendance.js'
import { recommend, rowsToCsv } from '../src/lib/faceLab.js'
import { meanBrightness, enhance, darken, averageFrames } from '../src/lib/lowlight.js'

const vec = (seed, jitter = 0) => Array.from({ length: 128 }, (_, i) => Math.sin(seed * 31 + i) * 0.2 + (jitter ? Math.cos(i * seed) * jitter : 0))
const img = (v, w = 16, h = 12) => ({ data: new Uint8ClampedArray(w * h * 4).fill(v), width: w, height: h })
const fakeStorage = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }

describe('augmentation', () => {
  it('tone operations change pixels as expected', () => {
    expect(brightness(img(100), 0.5).data[0]).toBe(50)
    expect(gammaAdjust(img(64), 0.5).data[0]).toBeGreaterThan(64)
    const n = noise(img(100), 8, 3)
    expect(Array.from(n.data).some((v) => v !== 100)).toBe(true)
    expect(Array.from(noise(img(100), 8, 3).data)).toEqual(Array.from(n.data))   // reproducible
  })
  it('plans 1-3 distinct operations, reproducibly', () => {
    for (let i = 0; i < 40; i++) {
      const plan = planVariant(7, i)
      expect(plan.length).toBeGreaterThanOrEqual(1)
      expect(plan.length).toBeLessThanOrEqual(3)
      expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length)
    }
    expect(planVariant(7, 3).map((p) => p.id)).toEqual(planVariant(7, 3).map((p) => p.id))
    expect(OPS.length).toBe(9)
  })
})

describe('screen helpers', () => {
  it('formats time and parses minutes', () => {
    expect(fmt(95)).toBe('1:35'); expect(fmt(0)).toBe('0:00')
    expect(minutesToSec('0.5')).toBe(30); expect(minutesToSec('45')).toBe(2700); expect(minutesToSec('')).toBe(0); expect(minutesToSec('-3')).toBe(0)
    expect(today(new Date(2026, 2, 9))).toBe('2026-03-09')
    expect(hm(new Date(2026, 0, 5, 9, 4, 0).getTime() / 1000)).toBe('09:04')
  })
})

describe('frame stacking', () => {
  it('averaging noisy frames of the same scene reduces the grain', () => {
    const base = img(40, 40, 30)
    const frames = [1, 2, 3, 4].map((seed) => darken(base, 0.9, { noise: 12, seed }))
    const sd = (im) => { const m = meanBrightness(im, 1); let v = 0, n = 0; for (let i = 0; i < im.data.length; i += 4) { v += (im.data[i] - m) ** 2; n++ } return Math.sqrt(v / n) }
    const single = sd(frames[0]), stacked = sd(averageFrames(frames))
    expect(stacked).toBeLessThan(single * 0.7)          // about half the grain with 4 frames
    expect(averageFrames([frames[0]])).toBe(frames[0])
  })
})

describe('dim-light lab helpers', () => {
  it('recommends a boost only when it clearly beats no boost', () => {
    const variants = [{ id: 'none' }, { id: 'boost' }, { id: 'stack' }]
    const mk = (a, b, c) => ({ level: 0.15, brightness: 20, n: 5, rates: { none: { correct: a, found: a, wrong: 0, singleCorrect: a }, boost: { correct: b, found: b, wrong: 0, singleCorrect: b }, stack: { correct: c, found: c, wrong: 0, singleCorrect: c } } })
    expect(recommend([mk(0, 0, 0.5)], variants).id).toBe('stack')
    expect(recommend([mk(0.2, 0.9, 0.3)], variants).id).toBe('boost')
    expect(recommend([mk(0.8, 0.85, 0.0)], variants).id).toBe('none')
    expect(rowsToCsv([mk(0, 0, 0.5)], variants).split('\n').length).toBe(2)
  })
})

describe('low-light helpers (shared with the drawing board)', () => {
  it('boost brightens a dark frame', () => {
    const d = darken(img(120), 0.2, { noise: 0 })
    expect(meanBrightness(enhance(d, { method: 'gentle' }))).toBeGreaterThan(meanBrightness(d) * 1.5)
  })
})

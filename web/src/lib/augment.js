// One photo -> many realistic variants (light, blur, noise, small tilt, zoom, shift, mirror).
// Same idea as augment_variants() in ai_engine/face_utils.py. These add variety in lighting, quality and small pose;
// they cannot invent a new head angle or expression.
import { mulberry32 } from './lowlight.js'

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v)

// ---- tone operations on { data, width, height } (RGBA) - pure, so they are unit-tested -----------------------------
export function mapPixels(img, fn) {
  const out = new Uint8ClampedArray(img.data.length)
  for (let i = 0; i < out.length; i += 4) {
    out[i] = fn(img.data[i], 0); out[i + 1] = fn(img.data[i + 1], 1); out[i + 2] = fn(img.data[i + 2], 2); out[i + 3] = 255
  }
  return { data: out, width: img.width, height: img.height }
}
export const brightness = (img, f) => mapPixels(img, (v) => v * f)
export const gammaAdjust = (img, g) => {
  const lut = new Uint8ClampedArray(256)
  for (let i = 0; i < 256; i++) lut[i] = 255 * Math.pow(i / 255, g)
  return mapPixels(img, (v) => lut[v | 0])
}
export function contrast(img, f) {
  let sum = 0
  for (let i = 0; i < img.data.length; i += 4) sum += (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3
  const m = sum / (img.data.length / 4)
  return mapPixels(img, (v) => clamp((v - m) * f + m))
}
export function noise(img, sigma, seed = 1) {
  const rng = mulberry32(seed)
  const g = () => Math.sqrt(-2 * Math.log(rng() + 1e-12)) * Math.cos(2 * Math.PI * rng())
  return mapPixels(img, (v) => clamp(v + g() * sigma))
}
export function blur3(img) {
  const { width: w, height: h, data: s } = img
  const out = new Uint8ClampedArray(s.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, c = 0
    for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++)
      for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
        const i = (yy * w + xx) * 4; r += s[i]; g += s[i + 1]; b += s[i + 2]; c++
      }
    const o = (y * w + x) * 4; out[o] = r / c; out[o + 1] = g / c; out[o + 2] = b / c; out[o + 3] = 255
  }
  return { data: out, width: w, height: h }
}

// ---- operation table. Tone ops work on ImageData-like objects, geometry ops return a transform for the canvas ------
const u = (rng, a, b) => a + rng() * (b - a)
export const OPS = [
  { id: 'brightness', label: 'Brightness', kind: 'tone', make: (rng) => { const f = u(rng, 0.25, 1.4); return { text: `${Math.round(f * 100)}% light`, run: (img) => brightness(img, f) } } },
  { id: 'gamma', label: 'Gamma', kind: 'tone', make: (rng) => { const g = u(rng, 0.6, 1.8); return { text: `gamma ${g.toFixed(1)}`, run: (img) => gammaAdjust(img, g) } } },
  { id: 'contrast', label: 'Contrast', kind: 'tone', make: (rng) => { const f = u(rng, 0.6, 1.4); return { text: `contrast ${f.toFixed(1)}`, run: (img) => contrast(img, f) } } },
  { id: 'blur', label: 'Soft focus', kind: 'tone', make: () => ({ text: 'soft focus', run: blur3 }) },
  { id: 'noise', label: 'Camera grain', kind: 'tone', make: (rng) => { const s = u(rng, 3, 10); const seed = Math.floor(rng() * 1e6); return { text: 'grain', run: (img) => noise(img, s, seed) } } },
  { id: 'rotate', label: 'Small tilt', kind: 'geo', make: (rng) => { const a = (rng() < 0.5 ? -1 : 1) * u(rng, 3, 15); return { text: `tilt ${a.toFixed(0)}°`, geo: { angle: a } } } },
  { id: 'zoom', label: 'Zoom', kind: 'geo', make: (rng) => { const z = u(rng, 0.9, 1.15); return { text: `zoom ${z.toFixed(2)}x`, geo: { zoom: z } } } },
  { id: 'shift', label: 'Shift', kind: 'geo', make: (rng) => ({ text: 'shift', geo: { dx: u(rng, -0.05, 0.05), dy: u(rng, -0.05, 0.05) } }) },
  { id: 'flip', label: 'Mirror', kind: 'geo', make: () => ({ text: 'mirror', geo: { flip: true } }) },
]

/** Picks 1-3 random operations for variant number `i` (deterministic for a given seed). */
export function planVariant(seed, i) {
  const rng = mulberry32(seed * 1009 + i * 7919 + 13)
  const count = 1 + Math.floor(rng() * 3)
  const pool = OPS.map((_, k) => k)
  const chosen = []
  while (chosen.length < count) chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
  return chosen.map((k) => ({ id: OPS[k].id, ...OPS[k].make(rng) }))
}

// ---- browser side: apply a plan to a canvas ---------------------------------------------------------------------
function geoCanvas(src, g) {
  const c = document.createElement('canvas')
  c.width = src.width; c.height = src.height
  const x = c.getContext('2d')
  x.translate(c.width / 2 + (g.dx || 0) * c.width, c.height / 2 + (g.dy || 0) * c.height)
  x.rotate(((g.angle || 0) * Math.PI) / 180)
  x.scale((g.zoom || 1) * (g.flip ? -1 : 1), g.zoom || 1)
  // fill the corners with a larger, blurred copy first, so tilted or shifted photos have no black or white borders
  x.save()
  x.filter = 'blur(10px)'
  x.drawImage(src, (-c.width * 1.6) / 2, (-c.height * 1.6) / 2, c.width * 1.6, c.height * 1.6)
  x.restore()
  x.drawImage(src, -c.width / 2, -c.height / 2)
  return c
}

export function applyPlan(srcCanvas, plan) {
  let cv = srcCanvas
  for (const step of plan) {
    if (step.geo) cv = geoCanvas(cv, step.geo)
    else {
      const ctx = cv.getContext('2d', { willReadFrequently: true })
      const out = step.run(ctx.getImageData(0, 0, cv.width, cv.height))
      const c = document.createElement('canvas')
      c.width = cv.width; c.height = cv.height
      c.getContext('2d').putImageData(new ImageData(out.data, out.width, out.height), 0, 0)
      cv = c
    }
  }
  return cv
}

/** `n` varied canvases from one photo canvas, each with a short text describing what changed. */
export function augmentVariants(srcCanvas, n, seed = 7) {
  return Array.from({ length: n }, (_, i) => {
    const plan = planVariant(seed, i)
    return { canvas: applyPlan(srcCanvas, plan), label: plan.map((p) => p.text).join(' + ') }
  })
}

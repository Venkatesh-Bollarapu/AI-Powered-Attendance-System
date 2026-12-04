// Dim-light lab helpers. The experiment itself runs in Python (server.py: OpenCV darkens the frames, then every boost
// is tried); the website only draws the answer and picks the recommendation.
export const MIN_RELIABLE_FRAMES = 8

/** Pick the boost to use: only recommend one if it beats "no boost" by at least `margin` in dim light (30% and darker). */
export function recommend(rows, variants, { margin = 0.1 } = {}) {
  const dim = rows.filter((r) => r.level <= 0.3)
  if (!dim.length) return { id: 'none', score: 0, base: 0 }
  const avg = (id) => dim.reduce((a, r) => a + r.rates[id].correct, 0) / dim.length
  const base = avg('none')
  let best = { id: 'none', score: base }
  for (const v of variants) {
    if (v.id === 'none') continue
    const sc = avg(v.id)
    if (sc >= base + margin && sc > best.score) best = { id: v.id, score: sc }
  }
  return { ...best, base }
}

export function rowsToCsv(rows, variants) {
  const head = ['brightness_level', 'mean_gray', 'frames']
  for (const v of variants) head.push(`${v.id}_found`, `${v.id}_correct`, `${v.id}_wrong`, `${v.id}_single_photo_correct`)
  const lines = [head.join(',')]
  for (const r of rows) {
    const line = [r.level, r.brightness.toFixed(1), r.n]
    for (const v of variants) { const c = r.rates[v.id]; line.push(c.found.toFixed(3), c.correct.toFixed(3), c.wrong.toFixed(3), c.singleCorrect.toFixed(3)) }
    lines.push(line.join(','))
  }
  return lines.join('\n')
}

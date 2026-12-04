import { useEffect, useRef, useState } from 'react'
import { darken, enhance } from '../lib/lowlight.js'
import { paintFace } from '../lib/illustration.js'

const W = 640, H = 400

export default function BeforeAfter() {
  const canvas = useRef(null)
  const imgs = useRef(null)
  const [pos, setPos] = useState(50)
  const draw = (p) => {
    const c = canvas.current
    if (!c || !imgs.current) return
    const ctx = c.getContext('2d')
    ctx.putImageData(imgs.current.dark, 0, 0)
    const x = Math.round((p / 100) * W)
    ctx.drawImage(imgs.current.boost, x, 0, W - x, H, x, 0, W - x, H)
  }
  useEffect(() => {
    const off = document.createElement('canvas')
    off.width = W; off.height = H
    const o = off.getContext('2d', { willReadFrequently: true })
    paintFace(o, W, H)
    const original = o.getImageData(0, 0, W, H)
    const dark = darken(original, 0.12, { noise: 5, seed: 3 })
    const boosted = enhance(dark, { method: 'gentle' })
    const boost = document.createElement('canvas')
    boost.width = W; boost.height = H
    boost.getContext('2d').putImageData(new ImageData(boosted.data, W, H), 0, 0)
    imgs.current = { dark: new ImageData(dark.data, W, H), boost }
    draw(50)
  }, [])
  return (
    <figure>
      <div className="relative overflow-hidden rounded-xl border border-rule">
        <canvas ref={canvas} width={W} height={H} className="block w-full" role="img" aria-label="A drawn face at 12 percent brightness on the left, and the same picture after the gentle boost on the right" />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${pos}%` }}>
          <span className="absolute top-1/2 left-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-brand shadow-lg">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m9 7-5 5 5 5M15 7l5 5-5 5" /></svg>
          </span>
        </div>
        <span className="absolute top-3 left-3 rounded-full bg-ink/80 px-3 py-1 text-xs font-medium text-white">Dim room</span>
        <span className="absolute top-3 right-3 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">After boost</span>
        <input type="range" min="0" max="100" value={pos} aria-label="Compare dim room and boosted picture"
          onChange={(e) => { const v = +e.target.value; setPos(v); draw(v) }}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
      </div>
      <figcaption className="mt-3 text-sm text-mute">A drawn face darkened to 12% brightness with camera-style grain, then brightened by the app’s gentle boost. A boost can make a picture easier to look at without making recognition better, which is why the lab measures it on your own camera.</figcaption>
    </figure>
  )
}

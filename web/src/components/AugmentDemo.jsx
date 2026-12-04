import { useEffect, useRef, useState } from 'react'
import { augmentVariants } from '../lib/augment.js'
import { paintFace } from '../lib/illustration.js'

// Runs the real augmentation code on a drawn face and shows the results.
export default function AugmentDemo() {
  const [tiles, setTiles] = useState([])
  const host = useRef(null)
  useEffect(() => {
    const src = document.createElement('canvas')
    src.width = 160; src.height = 160
    paintFace(src.getContext('2d', { willReadFrequently: true }), 160, 160)
    setTiles([{ canvas: src, label: 'Your photo' }, ...augmentVariants(src, 7, 11)])
  }, [])
  useEffect(() => {
    if (!host.current) return
    host.current.innerHTML = ''
    tiles.forEach((t, i) => {
      const fig = document.createElement('figure')
      fig.className = 'm-0'
      t.canvas.className = `block w-full rounded-lg border ${i === 0 ? 'border-brand ring-2 ring-brand/30' : 'border-rule'}`
      const cap = document.createElement('figcaption')
      cap.className = `mt-1.5 text-xs leading-snug ${i === 0 ? 'font-semibold text-brand' : 'text-mute'}`
      cap.textContent = t.label
      fig.append(t.canvas, cap)
      host.current.append(fig)
    })
  }, [tiles])
  return (
    <figure>
      <div ref={host} className="grid grid-cols-2 gap-3 sm:grid-cols-4" />
      <figcaption className="mt-4 text-sm text-mute">A drawn face, changed by the same code the app uses on a real photo. Each copy becomes extra face data, so a different light or camera is less of a surprise later.</figcaption>
    </figure>
  )
}

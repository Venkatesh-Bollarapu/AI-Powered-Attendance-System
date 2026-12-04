import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, Check, CheckCircle2, Download, Play, RotateCcw, UserPlus } from 'lucide-react'
import { Panel, btn, inputCls } from './ui.jsx'
import Chart from './Chart.jsx'
import { api, canvasBlob } from '../lib/api.js'
import { MIN_RELIABLE_FRAMES, recommend, rowsToCsv } from '../lib/faceLab.js'
import { W, H, drawCover, sleep } from '../lib/camera.js'

const T = typeof window !== 'undefined' ? window.__ROLLCALL_TEST__ || {} : {}   // lets automated tests shorten the run
const FRAMES = T.frames ?? 16
const INTERVAL = 350
const COLORS = { none: '#7c8aa8', boost: '#2339b3', stack: '#7a3fb0' }

export default function LabTab({ people, settings, setSettings, cam, startCamera, videoRef, active, goPeople }) {
  const preview = useRef(null)
  const [who, setWho] = useState('')
  const [phase, setPhase] = useState('ready') // ready | capturing | running | done | error
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState(null)
  const [msg, setMsg] = useState('')
  const [applied, setApplied] = useState(false)

  useEffect(() => { if (!who && people.length) setWho(people[0].id) }, [people, who])
  useEffect(() => {
    if (!active || cam !== 'on') return
    let raf
    const ctx = preview.current.getContext('2d')
    const loop = () => {
      const v = videoRef.current
      if (v && v.readyState >= 2) { ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); drawCover(ctx, v); ctx.restore() }
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [active, cam, videoRef])

  async function start() {
    setResult(null); setMsg(''); setApplied(false)
    try {
      setPhase('capturing'); setProgress(0)
      const blobs = []
      const c = document.createElement('canvas'); c.width = W; c.height = H
      const ctx = c.getContext('2d', { willReadFrequently: true })
      for (let i = 0; i < FRAMES; i++) {
        drawCover(ctx, videoRef.current)
        blobs.push(await canvasBlob(c, 0.9))
        setProgress((i + 1) / FRAMES)
        await sleep(INTERVAL)
      }
      setPhase('running'); setProgress(1)
      const res = await api.lab(blobs, { person_id: who, tolerance: settings.tolerance, noise: T.noise, levels: T.levels })
      if (res.framesUsable === 0) {
        setMsg('No face was found in the recorded frames. Sit facing the camera in good light, with your whole face visible, and run it again.')
        setPhase('error'); return
      }
      setResult({ ...res, rec: recommend(res.rows, res.variants) })
      setPhase('done')
    } catch (e) { setMsg(e.message || 'Something went wrong while measuring.'); setPhase('error') }
  }

  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([rowsToCsv(result.rows, result.variants)], { type: 'text/csv' }))
    a.download = 'rollcall-dimlight-results.csv'; a.click(); URL.revokeObjectURL(a.href)
  }
  const busy = phase === 'capturing' || phase === 'running'
  const person = people.find((p) => p.id === who)
  const pct = (x) => `${Math.round(x * 100)}%`
  const dim = result?.rows.filter((r) => r.level <= 0.3) ?? []
  const avg = (id) => (dim.length ? dim.reduce((a, r) => a + r.rates[id].correct, 0) / dim.length : 0)
  const label = (id) => result?.variants.find((v) => v.id === id)?.label ?? id
  const wrongTotal = result ? Math.max(...result.rows.flatMap((r) => result.variants.map((v) => r.rates[v.id].wrong))) : 0
  const groupsFor = (fn) => result.rows.map((r) => ({ label: `${Math.round(r.level * 100)}%`, sub: `gray ${r.brightness.toFixed(0)}`, values: fn(r) }))

  if (!people.length) {
    return (
      <Panel className="mx-auto max-w-xl text-center">
        <h1 className="font-display text-2xl font-bold">Dim-light lab</h1>
        <p className="mt-2 text-mute">The lab needs one enrolled person to sit in front of the camera. Add yourself first.</p>
        <button onClick={goPeople} className={`${btn.primary} mt-5`}><UserPlus size={18} /> Add a person</button>
      </Panel>
    )
  }

  return (
    <div>
      <div className="mb-6 max-w-3xl">
        <h1 className="font-display text-3xl font-bold">Dim-light lab</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-mute">A camera in a dim classroom gives a dark, grainy picture, and faces get missed. The Python program can brighten the picture before looking for faces, but brightening also makes the grain louder, so it does not always help. This tab <strong className="font-semibold text-ink">tests it on your own camera</strong> and tells you which setting works best. You do not need to sit in a dark room.</p>
        <div className="mt-4 rounded-xl border border-rule bg-card p-4 text-sm leading-relaxed">
          <h2 className="font-display text-base font-semibold">What is the “boost”?</h2>
          <p className="mt-1.5 text-mute">The camera gives the app a picture made of numbers, 0 (black) to 255 (white). In a dim room your face is only about 10 to 40, so the face finder cannot see eyes, nose and edges. The boost <strong className="font-semibold text-ink">changes those numbers before the Python program looks for faces</strong>. Three versions are compared here:</p>
          <dl className="mt-3 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {[
              ['No boost', 'The picture exactly as the camera gives it.'],
              ['Boost', 'OpenCV in Python softens grain with a light blur, makes the picture brighter with a brightness curve (gamma), then spreads the light and dark areas apart with CLAHE, a local contrast tool. Faces show more clearly, but grain gets louder too.'],
              ['Stacked boost', 'Averages the last 4 camera pictures first. The face is the same in each but the grain is random, so averaging cancels much of the grain. Then it applies the boost. Best for someone sitting still.'],
            ].map(([t, d]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="text-mute">{d}</dd></div>)}
          </dl>
          <p className="mt-3 text-mute"><strong className="font-semibold text-ink">What it cannot do:</strong> it cannot make light. If the room is nearly black, the camera records almost nothing and no software can recover a face. A lamp, or the “Brighter” camera exposure setting when your camera has it, helps more than any boost.</p>
        </div>
        <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          {[
            ['Sit in front of the camera', 'Choose who you are, face the camera in normal light, and press the button. It records a few seconds.'],
            ['The app darkens the recording', 'The Python server makes copies of your frames at 30%, 15% and 8% brightness with camera-like grain, and tries to recognise you in each one with every version above.'],
            ['Read the answer', 'The charts show how often you were still recognised. The recommendation says which boost to use, or to leave it off. Press Apply to use it in the Attendance tab.'],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-lg border border-rule bg-card p-3.5">
              <p className="font-semibold"><span className="mr-2 inline-grid size-5 place-items-center rounded-full bg-brand-soft text-xs text-brand">{i + 1}</span>{t}</p>
              <p className="mt-1.5 leading-relaxed text-mute">{d}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <label className="block text-sm"><span className="mb-1.5 block font-medium">Who is in front of the camera?</span>
            <select value={who} onChange={(e) => setWho(e.target.value)} className={inputCls} disabled={busy}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.roll ? ` (${p.roll})` : ''}</option>)}
            </select>
          </label>
          <div className="relative overflow-hidden rounded-xl border border-rule bg-ink">
            <canvas ref={preview} width={W} height={H} className="block aspect-[4/3] w-full" aria-label="Camera preview" />
            {cam !== 'on' && (
              <div className="absolute inset-0 grid place-items-center bg-ink/85 p-6 text-center text-white">
                <div><p className="mx-auto max-w-xs text-sm text-white/75">The lab uses a few seconds of your camera. The frames go only to your own Python server.</p>
                  <button onClick={startCamera} className={`${btn.primary} mt-4`}><Camera size={16} /> Start camera</button></div>
              </div>
            )}
            {busy && (
              <div className="absolute inset-x-0 bottom-0 bg-ink/85 p-4 text-white">
                <p className="mb-2 text-sm">{phase === 'capturing' ? `Look at the camera, ${person?.name ?? ''}. Keep your face visible and move a little…` : 'The Python server is darkening the frames and recognising the face…'}</p>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full bg-[#6ee7a8] transition-all" style={{ width: `${progress * 100}%` }} /></div>
              </div>
            )}
          </div>
          <button disabled={cam !== 'on' || busy || !who} onClick={start} className={`${btn.primary} w-full`}>
            {result ? <RotateCcw size={18} /> : <Play size={18} />} {result ? 'Run it again' : `Record ${Math.round((FRAMES * INTERVAL) / 1000)} seconds and measure`}
          </button>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-mute">
            <li>Do this in a well-lit room. The lab darkens your frames in software, so it needs a clear face to start from.</li>
            <li>The person in front of the camera must be the one selected above.</li>
            <li>With only one person enrolled, wrong-person matches cannot be measured. Enrol a second person for that.</li>
          </ul>
        </div>

        <Panel title="Results" className="min-h-72">
          {phase === 'error' && <p className="text-[15px] text-danger">{msg}</p>}
          {!result && phase !== 'error' && (
            <div className="text-[15px] leading-relaxed text-mute">
              <p>You will get two charts measured on your own camera:</p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5">
                <li><strong className="font-semibold text-ink">Recognised correctly</strong> at 100%, 30%, 15% and 8% brightness, with no boost, the boost, and the stacked boost.</li>
                <li><strong className="font-semibold text-ink">One photo vs one photo plus variations</strong>, so you can see whether the copies help.</li>
                <li>Only frames where your face was found at full brightness are counted.</li>
              </ul>
            </div>
          )}
          {result && (
            <div>
              {result.framesUsable < MIN_RELIABLE_FRAMES && (
                <div className="mb-4 flex gap-3 rounded-lg border border-unknown/40 bg-unknown-soft p-3 text-sm text-unknown">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                  <p>Only {result.framesUsable} of {result.framesCaptured} frames had a clear face, so these numbers are rough. Run it again facing the camera in good light.</p>
                </div>
              )}
              <h3 className="mb-2 text-sm font-semibold">Recognised correctly, by boost</h3>
              <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {result.variants.map((v) => <span key={v.id} className="inline-flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: COLORS[v.id] }} />{v.label}</span>)}
              </div>
              <Chart label="Recognised correctly at each brightness, by boost" series={result.variants.map((v) => ({ label: v.label, color: COLORS[v.id] }))}
                groups={groupsFor((r) => result.variants.map((v) => r.rates[v.id].correct))} />

              <div className="mt-4 rounded-lg border border-rule bg-paper p-4">
                <p className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} className="text-present" />
                  {result.rec.id === 'none' ? 'Recommendation: keep the boost off' : `Recommendation: use the ${label(result.rec.id).toLowerCase()}`}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-mute">
                  In dim light (30% brightness and darker) {person?.name} was recognised in {pct(avg('none'))} of frames with no boost
                  {result.variants.filter((v) => v.id !== 'none').map((v) => `, ${pct(avg(v.id))} with the ${v.label.toLowerCase()}`).join('')}.
                  {result.rec.id === 'none' ? ' No boost beat the plain picture by a clear margin on your camera.' : ''}
                </p>
                <button onClick={() => { setSettings((s) => (result.rec.id === 'none' ? { ...s, lowlight: 'off' } : { ...s, lowlight: 'auto', stack: result.rec.id === 'stack' ? 'on' : 'off' })); setApplied(true) }}
                  className={`${btn.primary} mt-3 !py-2`}>{applied ? <><Check size={16} /> Applied to attendance</> : 'Apply to attendance'}</button>
              </div>

              <h3 className="mt-6 mb-2 text-sm font-semibold">One photo vs one photo plus variations (no boost)</h3>
              <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: '#b6bfd2' }} />One photo only</span>
                <span className="inline-flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: '#0f8a4f' }} />Photo + variations</span>
              </div>
              <Chart label="Recognised correctly with one photo versus one photo plus variations" series={[{ label: 'One photo', color: '#b6bfd2' }, { label: 'Photo + variations', color: '#0f8a4f' }]}
                groups={groupsFor((r) => [r.rates.none.singleCorrect, r.rates.none.correct])} />

              <p className="mt-4 text-sm leading-relaxed text-mute">
                Measured on {result.framesUsable} of {result.framesCaptured} frames from this device, for {person?.name}. “Correct” means the closest enrolled person was {person?.name} and within the match strictness ({settings.tolerance.toFixed(2)}).
                {people.length < 2 ? ' Only one person is enrolled, so wrong-person matches were not measurable.' : wrongTotal > 0 ? ` Wrong-person matches reached ${pct(wrongTotal)} in some conditions.` : ' No wrong-person matches were seen.'} Results vary with camera, lighting and distance, so quote them as measured on your own setup.
              </p>
              <button onClick={download} className={`${btn.ghost} mt-4`}><Download size={16} /> Download CSV</button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}

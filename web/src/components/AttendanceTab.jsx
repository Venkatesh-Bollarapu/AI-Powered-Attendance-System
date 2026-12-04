import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, Check, Download, Loader2, Play, RotateCcw, Square, UserPlus } from 'lucide-react'
import { Panel, Segmented, Field, btn, inputCls } from './ui.jsx'
import { api, canvasBlob } from '../lib/api.js'
import { fmt, hm, minutesToSec } from '../lib/attendance.js'
import { W, H, drawCover, sleep } from '../lib/camera.js'

const PRESETS = [
  { label: 'Quick test', sub: '1 min, seen 30 s', classMin: '1', minSeenMin: '0.5' },
  { label: 'Short class', sub: '10 min, seen 7 min', classMin: '10', minSeenMin: '7' },
  { label: 'Period', sub: '45 min, seen 30 min', classMin: '45', minSeenMin: '30' },
]
const CLIENT = Math.random().toString(36).slice(2)   // tells the server which browser tab a picture comes from

export default function AttendanceTab({ people, sessions, refreshSessions, settings, setSettings, cam, camError, canBrighten, startCamera, videoRef, active, goPeople }) {
  const canvas = useRef(null)
  const latest = useRef({ faces: [], at: 0 })   // newest faces from the server; the video itself is drawn separately, so it stays smooth
  const [stats, setStats] = useState({ faces: 0, ms: 0, brightness: null, boosted: false, stacked: false, unknown: 0 })
  const [session, setSession] = useState({ running: false })
  const [error, setError] = useState('')
  const live = useRef({})
  live.current = { settings }
  const wasRunning = useRef(false)
  const running = !!session.running

  const apply = useCallback((s) => {
    setSession(s)
    if (wasRunning.current && !s.running) refreshSessions()      // the class just ended: load the saved result
    wasRunning.current = !!s.running
  }, [refreshSessions])

  // follow the class on the server (it keeps the clock, so it ends on time even if this page is busy)
  useEffect(() => {
    let alive = true
    const tick = async () => { try { const s = await api.session(); if (alive) apply(s) } catch { /* the header shows the status */ } }
    tick()
    const id = setInterval(tick, 700)
    return () => { alive = false; clearInterval(id) }
  }, [apply])

  // the camera loop: send a picture to the Python server, draw the faces it found
  useEffect(() => {
    if (!(active || running) || cam !== 'on') return
    let alive = true
    const cap = document.createElement('canvas'); cap.width = W; cap.height = H
    const cctx = cap.getContext('2d', { willReadFrequently: true })
    ;(async () => {
      while (alive) {
        const v = videoRef.current
        if (!v || v.readyState < 2) { await sleep(60); continue }
        drawCover(cctx, v)
        const s = live.current.settings
        const t0 = performance.now()
        let res
        try {
          res = await api.recognize(await canvasBlob(cap, 0.8), { lowlight: s.lowlight, tolerance: s.tolerance, stack: s.stack === 'on' ? 4 : 1, client: CLIENT })
          setError('')
        } catch (e) { setError(e.message); await sleep(1000); continue }
        if (!alive) break
        const ms = Math.round(performance.now() - t0)
        let unknown = 0
        for (const f of res.faces) if (!f.name) unknown++
        latest.current = { faces: res.faces, at: performance.now() }
        setStats({ faces: res.faces.length, ms, brightness: res.brightness, boosted: res.boosted, stacked: res.stacked, unknown })
        apply(res.session)
        await sleep(30)
      }
    })()
    return () => { alive = false }
  }, [active, running, cam, videoRef, apply])

  // the picture on screen: the live camera drawn at full speed, with the newest faces from the server on top
  useEffect(() => {
    if (!(active || running) || cam !== 'on') return
    const disp = canvas.current.getContext('2d')
    let raf = 0
    const frame = () => {
      const v = videoRef.current
      if (v && v.readyState >= 2) {
        disp.save(); disp.translate(W, 0); disp.scale(-1, 1); drawCover(disp, v); disp.restore()   // mirrored view
        const { faces, at } = latest.current
        if (performance.now() - at < 2500) {                  // do not keep old boxes when the server stops answering
          disp.font = '600 15px "Inter Variable", system-ui, sans-serif'
          for (const f of faces) {
            const { x, y, w, h } = f.box
            const mx = W - (x + w)
            const colour = f.name ? '#0f8a4f' : '#b45309'
            disp.lineWidth = 3; disp.strokeStyle = colour
            disp.strokeRect(mx, y, w, h)
            const label = f.name || 'Unknown'
            const tw = disp.measureText(label).width + 16
            disp.fillStyle = colour; disp.fillRect(mx - 1.5, y - 26, tw, 26)
            disp.fillStyle = '#fff'; disp.fillText(label, mx + 6, y - 7)
          }
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [active, running, cam, videoRef])

  const download = async () => {
    try {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([await api.csv()], { type: 'text/csv' }))
      a.download = `attendance-${new Date().toISOString().slice(0, 10)}.csv`
      a.click(); URL.revokeObjectURL(a.href)
    } catch (e) { setError(e.message) }
  }
  const set = (k) => (v) => setSettings((s) => ({ ...s, [k]: v }))

  const classSec = minutesToSec(settings.classMin)
  const needSec = minutesToSec(settings.minSeenMin)
  const problem = !people.length ? 'Add people first.'
    : !classSec ? 'Enter how long the class lasts.'
    : !needSec ? 'Enter how long a person must be seen.'
    : needSec > classSec ? 'A person cannot be required to stay longer than the class lasts.'
    : cam !== 'on' ? 'Start the camera first.' : ''
  const startClass = async () => {
    try { apply(await api.startSession({ label: settings.label, duration: classSec, min_seen: needSec })); setError('') } catch (e) { setError(e.message) }
  }
  const endClass = async () => {
    if (!confirm('End the class now? People seen for less than the required time will be marked absent.')) return
    try { await api.stopSession(); apply(await api.session()) } catch (e) { setError(e.message) }
  }
  const clearToday = async () => {
    if (!confirm('Clear all of today’s saved classes?')) return
    try { await api.clearSessions(); await refreshSessions() } catch (e) { setError(e.message) }
  }

  const last = sessions[sessions.length - 1]
  const lastPresent = last ? last.rows.filter((r) => r.status === 'present').length : 0
  const registerTitle = running ? 'Class in progress' : last ? `${last.label || 'Last class'} · ${lastPresent} of ${last.rows.length} present` : 'Register'
  const starting = cam === 'starting'

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div>
        <div className="relative overflow-hidden rounded-xl border border-rule bg-ink">
          <canvas ref={canvas} width={W} height={H} className="block aspect-[4/3] w-full" aria-label="Camera view with recognised faces outlined" />
          {cam === 'on' && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-ink/80 px-3 py-1.5 text-sm text-white">
              {stats.faces === 0 ? 'No face in view' : `${stats.faces} face${stats.faces > 1 ? 's' : ''} in view`}
            </div>
          )}
          {running && (
            <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-2 rounded-full bg-ink/80 px-3 py-1.5 text-sm tabular-nums text-white">
              <span className="size-2 animate-pulse rounded-full bg-[#ff6b6b]" />Class · {fmt(session.remaining ?? 0)} left
            </div>
          )}
          {starting && (
            <div className="absolute inset-0 grid place-items-center bg-ink/80 p-6 text-center text-white">
              <div><Loader2 className="mx-auto animate-spin" /><p className="mt-3 font-medium">Waiting for the camera…</p><p className="mt-1 text-sm text-white/70">Allow camera access in the browser prompt.</p></div>
            </div>
          )}
          {cam !== 'on' && !starting && (
            <div className="absolute inset-0 grid place-items-center bg-ink/85 p-6 text-center text-white">
              <div className="max-w-sm">
                <h1 className="font-display text-2xl font-bold">Take attendance with the camera</h1>
                {people.length === 0 ? (
                  <>
                    <p className="mt-2 text-sm text-white/75">Add at least one person first, so there is someone to recognise.</p>
                    <button onClick={goPeople} className={`${btn.primary} mt-5`}><UserPlus size={18} /> Add a person</button>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-white/75">Each camera picture is sent to your own Python server on this computer, which recognises the faces.</p>
                    {camError && <p role="alert" className="mt-4 rounded-lg bg-white/10 p-3 text-sm text-[#ffd9a8]">{camError}</p>}
                    <button onClick={startCamera} className={`${btn.primary} mt-5`}><Camera size={18} /> {camError ? 'Try again' : 'Start camera'}</button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ['Round trip', cam === 'on' ? `${stats.ms} ms` : '-'],
            ['Brightness', cam === 'on' && stats.brightness != null ? Math.round(stats.brightness) : '-'],
            ['Boost', cam === 'on' ? (stats.boosted ? (stats.stacked ? 'On, stacked' : 'On') : 'Off') : '-'],
            ['Unknown faces', cam === 'on' ? stats.unknown : '-'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-rule bg-card p-3"><p className="text-xs text-mute">{k}</p><p className="mt-0.5 font-semibold tabular-nums">{v}</p></div>
          ))}
        </div>
      </div>

      <aside className="space-y-4" aria-label="Class, register and settings">
        <Panel title="Class">
          {running ? (
            <div>
              <p className="font-display text-4xl font-bold tabular-nums">{fmt(session.remaining ?? 0)}</p>
              <p className="text-sm text-mute">left of {fmt(session.duration ?? 0)}. A person counts as present after being seen for {fmt(session.min_seen ?? 0)}.</p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper"><div className="h-full bg-brand transition-all" style={{ width: `${((session.elapsed ?? 0) / (session.duration || 1)) * 100}%` }} /></div>
              {cam !== 'on' && <p role="alert" className="mt-3 rounded-lg bg-unknown-soft p-2.5 text-sm text-unknown">The camera is off, so no time is being counted.</p>}
              <button onClick={endClass} className={`${btn.danger} mt-4 w-full`}><Square size={16} /> End class now</button>
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Class name" hint="Optional. Shown in the register and the CSV."><input value={settings.label} onChange={(e) => set('label')(e.target.value)} className={inputCls} maxLength={40} placeholder="e.g. Maths, period 2" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Class length (min)"><input type="number" inputMode="decimal" min="0.1" step="0.5" value={settings.classMin} onChange={(e) => set('classMin')(e.target.value)} className={inputCls} /></Field>
                <Field label="Must be seen (min)"><input type="number" inputMode="decimal" min="0.1" step="0.5" value={settings.minSeenMin} onChange={(e) => set('minSeenMin')(e.target.value)} className={inputCls} /></Field>
              </div>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button key={p.label} onClick={() => setSettings((s) => ({ ...s, classMin: p.classMin, minSeenMin: p.minSeenMin }))} title={p.sub}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${settings.classMin === p.classMin && settings.minSeenMin === p.minSeenMin ? 'border-brand bg-brand-soft text-brand' : 'border-rule text-mute hover:text-ink'}`}>{p.label}</button>
                ))}
              </div>
              {classSec > 0 && needSec > 0 && needSec <= classSec && (
                <p className="text-sm leading-relaxed text-mute">The class lasts <strong className="font-semibold text-ink">{fmt(classSec)}</strong>. Anyone seen for at least <strong className="font-semibold text-ink">{fmt(needSec)}</strong> ({Math.round((needSec / classSec) * 100)}% of it) is marked present. Everyone else is absent.</p>
              )}
              <button onClick={startClass} disabled={!!problem} className={`${btn.primary} w-full`}><Play size={16} /> Start class</button>
              {problem && <p className="-mt-2 text-sm text-mute">{problem}</p>}
            </div>
          )}
        </Panel>

        <Panel title={registerTitle}
          action={<div className="flex gap-1">
            <button onClick={download} disabled={!sessions.length} className="rounded-lg p-2 text-mute hover:bg-paper hover:text-ink disabled:opacity-40" title="Download CSV of today’s classes" aria-label="Download CSV"><Download size={18} /></button>
            <button onClick={clearToday} disabled={!sessions.length || running} className="rounded-lg p-2 text-mute hover:bg-paper hover:text-ink disabled:opacity-40" title="Clear today" aria-label="Clear today’s classes"><RotateCcw size={18} /></button>
          </div>}>
          {people.length === 0 ? <p className="text-sm text-mute">No one is enrolled yet. Open the People tab to add someone.</p>
            : running && session.rows ? (
              <ul className="divide-y divide-rule">
                {session.rows.map((r) => (
                  <li key={r.id} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate">{r.name}{r.roll && <span className="ml-2 text-xs text-mute">{r.roll}</span>}</span>
                      <span className={`inline-flex shrink-0 items-center gap-1 text-xs tabular-nums ${r.counted ? 'font-semibold text-present' : 'text-mute'}`}>
                        {r.counted && <Check size={13} />}{fmt(r.seconds)} / {fmt(session.min_seen)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper"><div className={`h-full transition-all ${r.counted ? 'bg-present' : 'bg-brand/60'}`} style={{ width: `${r.pct * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            ) : last ? (
              <div>
                <ul className="divide-y divide-rule">
                  {last.rows.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0 truncate">{r.name}{r.roll && <span className="ml-2 text-xs text-mute">{r.roll}</span>}
                        <span className="block text-xs text-mute">seen {fmt(r.seconds)} of {fmt(last.min_seen)} needed</span></span>
                      {r.status === 'present' ? <span className="shrink-0 rounded-full bg-present-soft px-2.5 py-0.5 text-xs font-semibold text-present">present</span>
                        : <span className="shrink-0 rounded-full bg-paper px-2.5 py-0.5 text-xs text-mute">absent</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-relaxed text-mute">
                  {hm(last.started)}–{hm(last.ended)}{last.early ? ' · ended early' : ''}. {sessions.length > 1 ? `${sessions.length} classes saved today; the CSV has all of them. ` : ''}
                  {last.db === 'saved' ? 'Also saved to the database.' : last.db === 'unreachable' ? 'Saved on the server. The database backend (Node + MongoDB) was not running.' : 'Saved on the server.'}
                </p>
              </div>
            ) : <p className="text-sm text-mute">No class taken yet today. Set the class length above and press Start class. Everyone enrolled is listed here with the time they were seen.</p>}
        </Panel>

        <Panel title="Settings">
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm text-mute">Low-light boost</p>
              <Segmented label="Low-light boost" value={settings.lowlight} onChange={set('lowlight')} options={[{ value: 'auto', label: 'Auto' }, { value: 'on', label: 'Always' }, { value: 'off', label: 'Off' }]} />
              <p className="mt-2 text-xs leading-relaxed text-mute">The server brightens dark pictures before looking for faces (OpenCV: light blur, brightness curve, local contrast). Auto only does it when the picture is dark.</p>
            </div>
            {settings.lowlight !== 'off' && (
              <div>
                <p className="mb-2 text-sm text-mute">Stack frames in the dark</p>
                <Segmented label="Stack frames" value={settings.stack} onChange={set('stack')} options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
                <p className="mt-2 text-xs leading-relaxed text-mute">Averages the last 4 camera pictures to remove grain before brightening. Best for people sitting still.</p>
              </div>
            )}
            {canBrighten && (
              <div>
                <p className="mb-2 text-sm text-mute">Camera exposure</p>
                <Segmented label="Camera exposure" value={settings.exposure} onChange={set('exposure')} options={[{ value: 'auto', label: 'Auto' }, { value: 'bright', label: 'Brighter' }]} />
                <p className="mt-2 text-xs leading-relaxed text-mute">Asks the camera itself to collect more light. This is the most effective fix in a dark room.</p>
              </div>
            )}
            <div>
              <div className="mb-2 flex items-baseline justify-between text-sm"><span className="text-mute">Match strictness</span><span className="font-semibold tabular-nums">{settings.tolerance.toFixed(2)}</span></div>
              <input type="range" min="0.4" max="0.65" step="0.01" value={settings.tolerance} onChange={(e) => set('tolerance')(+e.target.value)} aria-label="Match strictness" />
              <div className="mt-1 flex justify-between text-xs text-mute"><span>Stricter</span><span>More lenient</span></div>
              <p className="mt-2 text-xs leading-relaxed text-mute">Lower numbers reduce wrong matches but may miss people. Start at 0.55.</p>
            </div>
          </div>
        </Panel>
      </aside>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Loader2, RotateCcw, Trash2, Upload } from 'lucide-react'
import { Panel, Field, inputCls, btn } from './ui.jsx'
import { api, canvasBlob } from '../lib/api.js'
import { drawCover } from '../lib/camera.js'

const VARIATIONS = 12

function fileToCanvas(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, 800 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
      c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url); resolve(c)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')) }
    img.src = url
  })
}

export default function PeopleTab({ people, refreshPeople, cam, camError, startCamera, videoRef, streamRef }) {
  const [name, setName] = useState('')
  const [roll, setRoll] = useState('')
  const [consent, setConsent] = useState(false)
  const [photo, setPhoto] = useState(null)       // canvas
  const [preview, setPreview] = useState('')
  const [fromCam, setFromCam] = useState(false)    // the photo was taken with the camera (shown mirrored, like the live view)
  const liveRef = useRef(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [report, setReport] = useState(null)     // { name, used, total, tiles }
  const fileRef = useRef(null)

  const setCanvas = (c) => { setPhoto(c); setPreview(c.toDataURL('image/jpeg', 0.7)); setError(''); setReport(null) }
  const onFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try { setCanvas(await fileToCanvas(f)); setFromCam(false) } catch (err) { setError(err.message) }
  }
  const showLive = cam === 'on' && !photo
  // connect the visible preview to the camera stream whenever it appears
  useEffect(() => {
    const v = liveRef.current
    if (!showLive || !v || !streamRef.current) return
    v.srcObject = streamRef.current
    v.play().catch(() => {})
  }, [showLive, streamRef])
  const snap = () => {
    const v = videoRef.current
    if (!v || v.readyState < 2) return setError('Start the camera first and wait for the picture.')
    const c = document.createElement('canvas'); c.width = 640; c.height = 480
    drawCover(c.getContext('2d', { willReadFrequently: true }), v)
    setCanvas(c); setFromCam(true)
  }
  const retake = () => {
    setPhoto(null); setPreview(''); setReport(null); setError('')
    if (cam !== 'on') startCamera()
  }

  const add = async () => {
    setError(''); setReport(null)
    try {
      setBusy('Sending the photo to the Python server. It finds the face and makes 12 variations with OpenCV…')
      const res = await api.addPerson({ name, roll, consent: true, augment: VARIATIONS, photo: await canvasBlob(photo, 0.92) })
      await refreshPeople()
      setReport({ name: res.person.name, used: res.used, total: res.total, extra: res.several_faces, tiles: res.tiles })
      setName(''); setRoll(''); setConsent(false); setPhoto(null); setPreview(''); setFromCam(false)
    } catch (e) { setError(e.message) } finally { setBusy('') }
  }

  const remove = async (p) => {
    if (!confirm(`Remove ${p.name}? Their face data will be deleted from the server.`)) return
    try { await api.removePerson(p.id); await refreshPeople() } catch (e) { setError(e.message) }
  }

  const ready = photo && name.trim() && consent && !busy

  return (
    <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
      <Panel title="Add a person">
        <div className="space-y-4">
          <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="e.g. Asha Reddy" maxLength={60} /></Field>
          <Field label="Roll or ID number" hint="Optional. Shown in the register and the CSV."><input value={roll} onChange={(e) => setRoll(e.target.value)} className={inputCls} maxLength={30} /></Field>
          <div>
            <span className="mb-1.5 block text-sm font-medium">Photo</span>
            <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-lg border border-dashed border-rule bg-paper">
              {preview ? (
                <img src={preview} alt="Chosen photo" className={`h-full w-full object-contain ${fromCam ? '-scale-x-100' : ''}`} />
              ) : showLive ? (
                <>
                  <video ref={liveRef} muted playsInline aria-label="Live camera" className="h-full w-full -scale-x-100 object-cover" />
                  <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-ink/70 px-3 py-2 text-center text-xs text-white">Face the camera in good light, then press Capture photo.</p>
                </>
              ) : cam === 'starting' ? (
                <div className="p-6 text-center text-sm text-mute"><Loader2 className="mx-auto mb-2 animate-spin" size={22} />Waiting for the camera… allow access in the browser prompt.</div>
              ) : (
                <div className="p-6 text-center text-sm text-mute"><ImagePlus className="mx-auto mb-2" size={22} />Upload one sharp, front-facing photo, or use the camera.{cam === 'error' && camError && <span className="mt-2 block text-unknown">{camError}</span>}</div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {photo ? (
                <button onClick={retake} className={btn.ghost}><RotateCcw size={16} /> Retake</button>
              ) : showLive ? (
                <button onClick={snap} className={btn.primary}><Camera size={16} /> Capture photo</button>
              ) : (
                <button onClick={startCamera} disabled={cam === 'starting'} className={btn.ghost}><Camera size={16} /> {cam === 'error' ? 'Try the camera again' : 'Use camera'}</button>
              )}
              <button onClick={() => fileRef.current.click()} className={btn.ghost}><Upload size={16} /> Upload photo</button>
              <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" aria-label="Upload photo" />
            </div>
          </div>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-brand" />
            <span>This person agreed to have their face enrolled in this attendance list.</span>
          </label>
          <button onClick={add} disabled={!ready} className={`${btn.primary} w-full`}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Working…</> : 'Add person'}
          </button>
          {busy && <p className="text-sm text-mute" aria-live="polite">{busy}</p>}
          {error && <p role="alert" className="rounded-lg bg-unknown-soft p-3 text-sm text-unknown">{error}</p>}
        </div>
      </Panel>

      <div className="space-y-6">
        {report && (
          <Panel title={`${report.name} was added`}>
            <p className="text-sm text-mute">{report.used} of {report.total} variations had a clear face and were kept, next to the original photo. Greyed tiles were too dark, tilted or soft to find a face.{report.extra ? ' Several faces were in the photo; the largest one was used.' : ''}</p>
            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {report.tiles.map((t) => (
                <figure key={t.label} className="m-0">
                  <img src={t.image} alt={t.label} className={`block w-full rounded-md border ${t.ok ? 'border-present' : 'border-rule opacity-50'}`} />
                  <figcaption className="mt-1 text-[11px] leading-tight text-mute">{t.label}{t.ok ? '' : ' (no face found)'}</figcaption>
                </figure>
              ))}
            </div>
          </Panel>
        )}
        <Panel title={`People (${people.length})`}>
          {people.length === 0 ? <p className="text-sm text-mute">No one yet. Add a person using the form. Their data stays on your computer, in the Python server’s folder.</p> : (
            <ul className="divide-y divide-rule">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  {p.thumb ? <img src={p.thumb} alt="" className="size-12 rounded-lg object-cover" /> : <span className="size-12 rounded-lg bg-paper" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-mute">{p.roll ? `${p.roll} · ` : ''}{p.samples} face samples</p>
                  </div>
                  <button onClick={() => remove(p)} className="rounded-lg p-2 text-mute hover:bg-paper hover:text-danger" aria-label={`Remove ${p.name}`}><Trash2 size={18} /></button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs leading-relaxed text-mute">Stored by the Python server in its own folder (ai_engine/server_data) as numbers and a small thumbnail. Copy that folder to move everyone to another computer. Nothing is sent anywhere else.</p>
        </Panel>
      </div>
    </div>
  )
}

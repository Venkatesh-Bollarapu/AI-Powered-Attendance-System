import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, CameraOff, Check, Copy, Loader2, Lock } from 'lucide-react'
import { Brand } from './Landing.jsx'
import PeopleTab from '../components/PeopleTab.jsx'
import AttendanceTab from '../components/AttendanceTab.jsx'
import LabTab from '../components/LabTab.jsx'
import { Panel, btn, inputCls } from '../components/ui.jsx'
import { accessCode, api, DEFAULT_SERVER, isLocal, serverBase, setAccessCode, setServerBase } from '../lib/api.js'
import { applyExposure, cameraMessage, canBrighten as camCanBrighten } from '../lib/camera.js'

const SETTINGS_KEY = 'rollcall:settings:v2'
const defaults = { lowlight: 'auto', stack: 'on', tolerance: 0.55, exposure: 'auto', label: '', classMin: '1', minSeenMin: '0.5' }
const loadSettings = () => { try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) } } catch { return defaults } }

const COMMANDS = `cd ai_engine
pip install -r requirements.txt
python server.py`

function ServerAddress({ onRetry }) {
  const [addr, setAddr] = useState(serverBase() || window.location.origin)
  return (
    <div className="mt-2 flex gap-2">
      <input value={addr} onChange={(e) => setAddr(e.target.value)} className={inputCls} aria-label="Server address" />
      <button onClick={() => { setServerBase(addr.trim() === DEFAULT_SERVER ? '' : addr.trim()); onRetry() }} className={btn.ghost}>Save</button>
    </div>
  )
}

function RunLocally({ onRetry }) {
  const [copied, setCopied] = useState(false)
  return (
    <>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">The face recognition runs in your Python program (OpenCV, MediaPipe and dlib). Open a terminal in the project folder and run:</p>
      <pre className="mt-4 overflow-x-auto rounded-lg bg-ink p-4 text-sm leading-relaxed text-white">{COMMANDS}</pre>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => { navigator.clipboard?.writeText(COMMANDS); setCopied(true); setTimeout(() => setCopied(false), 1500) }} className={btn.ghost}>{copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy commands</>}</button>
        <button onClick={onRetry} className={btn.primary}>I started it, check again</button>
      </div>
      <p className="mt-4 text-sm text-mute">This page looks for the server at:</p>
      <ServerAddress onRetry={onRetry} />
    </>
  )
}

function Offline({ onRetry }) {
  if (isLocal()) {
    return (
      <Panel className="mx-auto max-w-2xl">
        <h1 className="font-display text-2xl font-bold">Start the Python server</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-mute">This website is the screen, and it needs the Python server.</p>
        <RunLocally onRetry={onRetry} />
      </Panel>
    )
  }
  return (
    <Panel className="mx-auto max-w-2xl">
      <h1 className="flex items-center gap-2 font-display text-2xl font-bold"><Loader2 className="animate-spin text-brand" size={22} /> Waking up the Python server</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">The server runs online, and free hosting puts it to sleep when nobody is using it. Waking it takes about a minute. This page keeps checking by itself, so you can just wait here.</p>
      <div className="mt-3"><button onClick={onRetry} className={btn.ghost}>Check now</button></div>
      <details className="mt-5 border-t border-rule pt-4 text-sm">
        <summary className="cursor-pointer font-medium text-ink">Still nothing? Run it on your own computer instead</summary>
        <RunLocally onRetry={onRetry} />
      </details>
    </Panel>
  )
}

function Connecting() {
  return (
    <Panel className="mx-auto max-w-2xl">
      <h1 className="flex items-center gap-2 font-display text-2xl font-bold"><Loader2 className="animate-spin text-brand" size={22} /> Connecting to the Python server</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">This takes a few seconds. If the server was asleep, the next screen tells you.</p>
    </Panel>
  )
}

function Warming() {
  return (
    <Panel className="mx-auto max-w-2xl">
      <h1 className="flex items-center gap-2 font-display text-2xl font-bold"><Loader2 className="animate-spin text-brand" size={22} /> Loading the face engine</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">The Python server is awake and is loading OpenCV, MediaPipe and dlib. After a sleep this takes up to a minute on the free server. The camera opens by itself when it is ready.</p>
    </Panel>
  )
}

function Locked({ onDone }) {
  const [code, setCode] = useState('')
  const [tried, setTried] = useState(Boolean(accessCode()))
  return (
    <Panel className="mx-auto max-w-md">
      <h1 className="flex items-center gap-2 font-display text-2xl font-bold"><Lock size={22} className="text-brand" /> Enter the access code</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">This server stores faces and names, so it asks for a code first. Ask the person who runs it.</p>
      <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); setAccessCode(code.trim()); setTried(true); await onDone() }}>
        <input type="password" value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} aria-label="Access code" autoFocus />
        <button type="submit" className={btn.primary}>Open</button>
      </form>
      {tried && <p className="mt-3 text-sm text-unknown" role="alert">That code did not work. Check it and try again.</p>}
    </Panel>
  )
}

export default function Console() {
  const [tab, setTab] = useState(window.location.hash.includes('tab=lab') ? 'lab' : 'attendance')
  const [server, setServer] = useState({ online: false, checked: false, info: null, locked: false })
  const [people, setPeople] = useState([])
  const [sessions, setSessions] = useState([])
  const [settings, setSettings] = useState(loadSettings)
  const [cam, setCam] = useState('off') // off | starting | on | error
  const [camError, setCamError] = useState('')
  const [canBrighten, setCanBrighten] = useState(false)
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  const refreshPeople = useCallback(async () => { try { setPeople(await api.people()) } catch { /* shown by the status */ } }, [])
  const refreshSessions = useCallback(async () => { try { setSessions(await api.sessions()) } catch { /* shown by the status */ } }, [])
  const check = useCallback(async () => {
    try {
      const info = await api.health()
      let locked = false
      if (info.locked) { try { await api.auth() } catch (e) { if (e.status === 401) locked = true; else throw e } }
      setServer((s) => { if (!locked && (!s.online || s.locked)) { refreshPeople(); refreshSessions() } return { online: true, checked: true, info, locked } })
    } catch { setServer({ online: false, checked: true, info: null, locked: false }) }
  }, [refreshPeople, refreshSessions])
  useEffect(() => { check(); const id = setInterval(check, 4000); return () => clearInterval(id) }, [check])
  useEffect(() => { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) }, [settings])

  const startCamera = useCallback(async () => {
    if (streamRef.current) return
    setCam('starting'); setCamError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false })
      streamRef.current = stream
      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setCanBrighten(camCanBrighten(stream.getVideoTracks()[0]))
      setCam('on')
    } catch (e) {
      setCam('error'); setCamError(cameraMessage(e))
    }
  }, [])
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCam('off')
  }, [])
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (cam === 'on' && track) applyExposure(track, settings.exposure === 'bright').catch(() => {})
  }, [cam, settings.exposure])
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])

  const shared = { people, refreshPeople, sessions, refreshSessions, settings, setSettings, cam, camError, canBrighten, startCamera, videoRef, streamRef }
  const tabs = [['attendance', 'Attendance'], ['people', `People (${people.length})`], ['lab', 'Dim-light lab']]

  return (
    <div className="min-h-screen">
      <video ref={videoRef} playsInline muted className="hidden" />
      <header className="border-b border-rule bg-paper/85 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:h-16 sm:flex-nowrap sm:py-0">
          <div className="flex items-center gap-4">
            <a href="#/" className="flex items-center gap-2 text-sm text-mute transition hover:text-ink" aria-label="Back to home"><ArrowLeft size={18} /><span className="hidden sm:inline">Home</span></a>
            <Brand />
          </div>
          {server.online && !server.locked && server.info?.ready !== false && (
            <div role="tablist" aria-label="Sections" className="order-last flex w-full rounded-lg border border-rule bg-card p-1 text-sm sm:order-none sm:w-auto">
              {tabs.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition sm:flex-none ${tab === id ? 'bg-brand-soft text-brand' : 'text-mute hover:text-ink'}`}>{label}</button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium ${server.online && !server.locked ? 'border-present/30 bg-present-soft text-present' : 'border-unknown/30 bg-unknown-soft text-unknown'}`} role="status">
              <span className={`size-2 rounded-full ${server.online && !server.locked ? 'bg-present' : 'bg-unknown'}`} />{server.locked ? 'Access code needed' : server.online && server.info?.ready === false ? 'Loading face engine' : server.online ? 'Python server connected' : server.checked ? (isLocal() ? 'Server not running' : 'Server asleep') : 'Checking…'}
            </span>
            {cam === 'on' && <button onClick={stopCamera} className="hidden items-center gap-2 rounded-lg border border-rule bg-card px-3 py-1.5 text-sm text-mute hover:text-ink sm:inline-flex"><CameraOff size={16} /> Stop</button>}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        {!server.online ? (server.checked ? <Offline onRetry={check} /> : <Connecting />) : server.locked ? <Locked onDone={check} /> : server.info?.ready === false ? <Warming /> : (
          <>
            <div className={tab === 'attendance' ? '' : 'hidden'}><AttendanceTab {...shared} active={tab === 'attendance'} goPeople={() => setTab('people')} /></div>
            <div className={tab === 'people' ? '' : 'hidden'}><PeopleTab {...shared} /></div>
            <div className={tab === 'lab' ? '' : 'hidden'}><LabTab {...shared} active={tab === 'lab'} goPeople={() => setTab('people')} /></div>
          </>
        )}
      </main>
    </div>
  )
}

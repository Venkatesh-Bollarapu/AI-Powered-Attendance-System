// The website is only the screen: every face is found and recognised by the Python server (server.py).
const KEY = 'rollcall:server'
const CODE = 'rollcall:code'

/** Server address baked in when the website is built (GitHub variable SERVER_URL). Empty text = the page and the server share one address. */
const BUILT_IN = import.meta.env.VITE_SERVER_URL
export const DEFAULT_SERVER = BUILT_IN === undefined ? 'http://localhost:8000' : BUILT_IN.replace(/\/+$/, '')

/** Where the Python server is: the address saved in this browser, else the built-in one. When the server serves this page itself, it is the same address. */
export const serverBase = () => {
  try { const v = localStorage.getItem(KEY); if (v) return v.replace(/\/+$/, '') } catch { /* ignore */ }
  if (window.location.port === '8000' || /\.(onrender\.com|hf\.space)$/.test(window.location.hostname)) return ''
  return DEFAULT_SERVER
}
export const setServerBase = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY) } catch { /* ignore */ } }
export const isLocal = () => /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:|\/|$)/.test(serverBase() || window.location.origin)

/** Access code (only needed when the server was started with ATTENDANCE_KEY). */
export const accessCode = () => { try { return localStorage.getItem(CODE) || '' } catch { return '' } }
export const setAccessCode = (v) => { try { v ? localStorage.setItem(CODE, v) : localStorage.removeItem(CODE) } catch { /* ignore */ } }

async function call(path, opts = {}, timeoutMs = 0) {
  let r
  const headers = { ...opts.headers }
  const code = accessCode()
  if (code) headers['X-Access-Key'] = code
  try {
    r = await fetch(serverBase() + path, { ...opts, headers, signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined })
  } catch { throw new Error(isLocal() ? 'The Python server cannot be reached. Start it with:  python server.py' : 'The Python server cannot be reached. It may be waking up; wait a minute and try again.') }
  if (!r.ok) {
    let msg = ''
    try { msg = (await r.json()).detail } catch { /* not json */ }
    const err = new Error(typeof msg === 'string' && msg ? msg : `The server answered with an error (${r.status}).`)
    err.status = r.status
    throw err
  }
  return r
}
const json = async (path, opts, timeoutMs) => (await call(path, opts, timeoutMs)).json()
const form = (fields) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) {
    if (v == null) continue
    if (v instanceof Blob) f.append(k, v, `${k}.jpg`); else f.append(k, String(v))
  }
  return f
}
export const canvasBlob = (canvas, q = 0.85) => new Promise((res) => canvas.toBlob(res, 'image/jpeg', q))

export const api = {
  health: () => json('/api/health', {}, 8000),
  auth: () => json('/api/auth', {}, 8000),
  people: () => json('/api/people'),
  addPerson: (fields) => json('/api/people', { method: 'POST', body: form(fields) }),
  removePerson: (id) => json(`/api/people/${id}`, { method: 'DELETE' }),
  recognize: (blob, opts) => json('/api/recognize', { method: 'POST', body: form({ image: blob, ...opts }) }),
  startSession: (fields) => json('/api/session/start', { method: 'POST', body: form(fields) }),
  session: () => json('/api/session'),
  stopSession: () => json('/api/session/stop', { method: 'POST' }),
  sessions: () => json('/api/sessions'),
  clearSessions: () => json('/api/sessions', { method: 'DELETE' }),
  csv: async () => (await call('/api/sessions.csv')).text(),
  lab: (blobs, fields) => {
    const f = form(fields)
    blobs.forEach((b, i) => f.append('frames', b, `frame${i}.jpg`))
    return json('/api/lab', { method: 'POST', body: f })
  },
}

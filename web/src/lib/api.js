// The website is only the screen: every face is found and recognised by the Python server (server.py).
const KEY = 'rollcall:server'

/** Where the Python server is. When the page is served by the server itself (port 8000) this is the same address. */
export const serverBase = () => {
  try { const v = localStorage.getItem(KEY); if (v) return v.replace(/\/+$/, '') } catch { /* ignore */ }
  return window.location.port === '8000' ? '' : 'http://localhost:8000'
}
export const setServerBase = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY) } catch { /* ignore */ } }
export const DEFAULT_SERVER = 'http://localhost:8000'

async function call(path, opts) {
  let r
  try { r = await fetch(serverBase() + path, opts) } catch { throw new Error('The Python server cannot be reached. Start it with:  python server.py') }
  if (!r.ok) {
    let msg = ''
    try { msg = (await r.json()).detail } catch { /* not json */ }
    throw new Error(typeof msg === 'string' && msg ? msg : `The server answered with an error (${r.status}).`)
  }
  return r
}
const json = async (path, opts) => (await call(path, opts)).json()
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
  health: () => json('/api/health'),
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

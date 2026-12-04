// Small helpers for the screen. The timing itself (who was seen for how long) is done by the Python server.
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** 95 -> "1:35" */
export const fmt = (sec) => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
/** Minutes typed in a box ("0.5", "45") -> whole seconds, or 0 when it is not a usable number. */
export const minutesToSec = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 60) : 0 }
/** Seconds since 1970 (what the server sends) -> "09:04" */
export const hm = (sec) => new Date(sec * 1000).toTimeString().slice(0, 5)

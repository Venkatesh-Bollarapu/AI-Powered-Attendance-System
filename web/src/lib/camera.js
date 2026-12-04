export const W = 640
export const H = 480

export function cameraMessage(e) {
  if (!window.isSecureContext) return 'The camera only works on HTTPS pages or on localhost.'
  if (e?.name === 'NotAllowedError') return 'Camera access was blocked. Allow the camera for this site in the browser’s address bar, then try again.'
  if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') return 'No camera was found. You can still add people from photos.'
  if (e?.name === 'NotReadableError') return 'The camera is being used by another app. Close it and try again.'
  return e?.message || 'The camera could not be started.'
}

/** Draws the video centred and cropped to 4:3, unmirrored (faces are recognised on the unmirrored picture). */
export function drawCover(ctx, source, w = W, h = H) {
  const vw = source.videoWidth || source.width || w
  const vh = source.videoHeight || source.height || h
  const s = Math.max(w / vw, h / vh)
  const sw = w / s, sh = h / s
  ctx.drawImage(source, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h)
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** True when the camera lets the page change its exposure (many laptop cameras do not, and then the option is hidden). */
export const canBrighten = (track) => !!track?.getCapabilities?.().exposureCompensation

/** Asks the camera to expose for longer / brighter. Safe to call on any camera: unsupported settings are skipped. */
export async function applyExposure(track, bright) {
  const caps = track?.getCapabilities?.() ?? {}
  const adv = {}
  if (caps.exposureMode?.includes('continuous')) adv.exposureMode = 'continuous'
  if (caps.exposureCompensation) {
    const { min, max } = caps.exposureCompensation
    adv.exposureCompensation = bright ? Math.min(max, 2) : Math.min(max, Math.max(min, 0))
  }
  if (Object.keys(adv).length) await track.applyConstraints({ advanced: [adv] })
}

// A drawn (not photographed) face, used on the landing page to demonstrate the real augmentation and low-light code.
export function paintFace(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#dfe6f3'); g.addColorStop(1, '#b9c6de')
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  const cx = w / 2, s = Math.min(w, h)
  ctx.fillStyle = '#2f3a5f'                                                  // shoulders
  ctx.beginPath(); ctx.ellipse(cx, h * 1.02, s * 0.5, s * 0.3, 0, Math.PI, 0); ctx.fill()
  ctx.fillStyle = '#c98f6b'; ctx.fillRect(cx - s * 0.06, h * 0.62, s * 0.12, s * 0.12) // neck
  ctx.fillStyle = '#2b2118'                                                   // hair
  ctx.beginPath(); ctx.ellipse(cx, h * 0.37, s * 0.235, s * 0.255, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#d9a07a'                                                   // face
  ctx.beginPath(); ctx.ellipse(cx, h * 0.43, s * 0.19, s * 0.235, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#fff'                                                      // eyes
  for (const dx of [-0.075, 0.075]) { ctx.beginPath(); ctx.ellipse(cx + s * dx, h * 0.4, s * 0.035, s * 0.02, 0, 0, Math.PI * 2); ctx.fill() }
  ctx.fillStyle = '#2b2118'
  for (const dx of [-0.075, 0.075]) { ctx.beginPath(); ctx.arc(cx + s * dx, h * 0.4, s * 0.012, 0, Math.PI * 2); ctx.fill() }
  ctx.strokeStyle = '#2b2118'; ctx.lineWidth = s * 0.012; ctx.lineCap = 'round'
  for (const dx of [-0.075, 0.075]) { ctx.beginPath(); ctx.moveTo(cx + s * (dx - 0.04), h * 0.365); ctx.lineTo(cx + s * (dx + 0.04), h * 0.36); ctx.stroke() }
  ctx.strokeStyle = '#b5654f'; ctx.lineWidth = s * 0.014                      // nose + mouth
  ctx.beginPath(); ctx.moveTo(cx, h * 0.42); ctx.lineTo(cx - s * 0.015, h * 0.47); ctx.lineTo(cx + s * 0.012, h * 0.47); ctx.stroke()
  ctx.beginPath(); ctx.arc(cx, h * 0.5, s * 0.05, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke()
}

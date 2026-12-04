// Grouped bar chart as inline SVG. groups: [{ label, sub, values: [0..1, ...] }], series: [{ label, color }]
export default function Chart({ groups, series, label }) {
  const cw = 560, ch = 240, pad = { l: 40, r: 10, t: 22, b: 44 }
  const iw = cw - pad.l - pad.r, ih = ch - pad.t - pad.b
  const gw = iw / groups.length
  const bw = Math.min(26, gw / (series.length + 1))
  const y = (v) => pad.t + ih * (1 - v)
  return (
    <svg viewBox={`0 0 ${cw} ${ch}`} className="w-full" role="img" aria-label={label}>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={cw - pad.r} y1={y(t)} y2={y(t)} stroke="#d8deea" />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#56637f">{t * 100}%</text>
        </g>
      ))}
      {groups.map((g, i) => {
        const cx = pad.l + gw * (i + 0.5)
        const start = cx - (series.length * bw + (series.length - 1) * 3) / 2
        return (
          <g key={g.label}>
            {series.map((s, k) => {
              const x = start + k * (bw + 3), v = g.values[k]
              return (
                <g key={s.label}>
                  <rect x={x} y={y(v)} width={bw} height={Math.max(ih * v, 0)} rx="3" fill={s.color} />
                  <text x={x + bw / 2} y={y(v) - 5} textAnchor="middle" fontSize="10.5" fill="#0f1b3d">{Math.round(v * 100)}</text>
                </g>
              )
            })}
            <text x={cx} y={ch - 22} textAnchor="middle" fontSize="12" fill="#0f1b3d">{g.label}</text>
            <text x={cx} y={ch - 8} textAnchor="middle" fontSize="10" fill="#56637f">{g.sub}</text>
          </g>
        )
      })}
    </svg>
  )
}

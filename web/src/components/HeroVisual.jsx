// A looping illustration of the idea: faces in a camera view get named, and the register fills in.
const PEOPLE = [
  { name: 'Asha', x: 92, tone: '#d9a07a', hair: '#2b2118', t: 1.0 },
  { name: 'Bala', x: 232, tone: '#c98f6b', hair: '#171717', t: 2.6 },
  { name: 'Charu', x: 372, tone: '#e1b08f', hair: '#4a2f1f', t: 4.2 },
]
const DUR = 9

function Head({ x, tone, hair }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx="50" cy="262" rx="62" ry="40" fill="#34406b" />
      <ellipse cx="50" cy="150" rx="40" ry="46" fill={hair} />
      <ellipse cx="50" cy="158" rx="34" ry="42" fill={tone} />
      <circle cx="38" cy="153" r="3.2" fill="#2b2118" /><circle cx="62" cy="153" r="3.2" fill="#2b2118" />
      <path d="M40 178q10 8 20 0" fill="none" stroke="#b5654f" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  )
}

export default function HeroVisual() {
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const fade = (t) => (still ? null : <animate attributeName="opacity" values="0;0;1;1;0" keyTimes={`0;${t / DUR};${(t + 0.25) / DUR};0.93;1`} dur={`${DUR}s`} repeatCount="indefinite" />)
  return (
    <div className="overflow-hidden rounded-xl border border-rule bg-card shadow-[0_20px_50px_-24px_rgba(15,27,61,0.35)]">
      <div className="grid sm:grid-cols-[1.5fr_1fr]">
        <svg viewBox="0 0 520 330" className="block w-full bg-[#e6ebf5]" role="img" aria-label="Illustration: three faces in a camera view are recognised one by one and ticked off a register">
          <rect width="520" height="330" fill="#e6ebf5" />
          {PEOPLE.map((p) => <Head key={p.name} {...p} />)}
          {PEOPLE.map((p) => (
            <g key={p.name} opacity={still ? 1 : 0}>
              {fade(p.t)}
              <rect x={p.x + 4} y="96" width="92" height="116" rx="6" fill="none" stroke="#0f8a4f" strokeWidth="3" />
              <rect x={p.x + 4} y="68" width="92" height="26" rx="5" fill="#0f8a4f" />
              <text x={p.x + 50} y="86" textAnchor="middle" fontSize="14" fontWeight="600" fill="#fff" fontFamily="Inter Variable, sans-serif">{p.name}</text>
            </g>
          ))}
          <rect x="12" y="12" width="118" height="26" rx="13" fill="#0f1b3d" opacity="0.85" />
          <circle cx="29" cy="25" r="5" fill="#ff5a4f" />
          <text x="42" y="30" fontSize="12.5" fill="#fff" fontFamily="Inter Variable, sans-serif">Camera on</text>
        </svg>
        <div className="border-t border-rule p-5 sm:border-t-0 sm:border-l">
          <p className="font-display text-sm font-semibold">Today’s register</p>
          <ul className="ledger mt-3">
            {PEOPLE.map((p) => (
              <li key={p.name} className="flex h-10 items-center justify-between text-sm">
                <span>{p.name}</span>
                <span className="relative inline-flex h-6 items-center">
                  <span className="rounded-full bg-paper px-2.5 py-0.5 text-xs text-mute">absent</span>
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-present-soft text-xs font-semibold text-present" style={still ? undefined : { opacity: 0, animation: `tick${p.name} ${DUR}s infinite` }}>
                    present
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <style>{PEOPLE.map((p) => `@keyframes tick${p.name}{0%,${((p.t + 0.3) / DUR) * 100}%{opacity:0}${((p.t + 0.6) / DUR) * 100}%,93%{opacity:1}100%{opacity:0}}`).join('')}</style>
        </div>
      </div>
    </div>
  )
}

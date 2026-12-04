export const btn = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark',
  ghost: 'inline-flex items-center justify-center gap-2 rounded-lg border border-rule bg-card px-4 py-2.5 text-sm font-medium text-ink transition hover:border-mute',
  danger: 'inline-flex items-center justify-center gap-2 rounded-lg border border-rule bg-card px-3 py-2 text-sm font-medium text-danger transition hover:border-danger',
}

export function Segmented({ label, value, onChange, options }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border border-rule bg-paper p-1">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-md px-2 py-1.5 text-sm font-medium transition ${value === o.value ? 'bg-card text-brand shadow-sm ring-1 ring-rule' : 'text-mute hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Panel({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-rule bg-card p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  )
}
export const inputCls = 'w-full rounded-lg border border-rule bg-card px-3 py-2 text-sm outline-none transition focus:border-brand'

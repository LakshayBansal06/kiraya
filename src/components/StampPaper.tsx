import { useId, type ReactNode } from 'react'

/**
 * The page's signature surface: Indian non-judicial e-stamp paper. A guilloche band,
 * a serial strip and a round seal, drawn in the theme's ink-blue. Used for the hero
 * demo, the sample agreements and the report's document.
 */
export function StampPaper({ serial, state, children, className = '', compact = false }: { serial: string; state?: string; children: ReactNode; className?: string; compact?: boolean }) {
  return (
    <div className={`paper ${compact ? 'paper--compact' : ''} ${className}`}>
      <div className="paper__band" aria-hidden="true">
        <span className="paper__guilloche" />
        <span className="paper__title">India non-judicial</span>
        <Seal />
      </div>
      <div className="paper__strip" aria-hidden="true">
        <span className="num">{serial}</span>
        {state && <span>{state}</span>}
      </div>
      <div className="paper__body">{children}</div>
    </div>
  )
}

export function Seal({ size = 56 }: { size?: number }) {
  const ring = `seal-ring-${useId().replace(/:/g, '')}`
  return (
    <svg className="seal" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <path id={ring} d="M50 50 m-36 0 a36 36 0 1 1 72 0 a36 36 0 1 1 -72 0" />
      </defs>
      <circle cx="50" cy="50" r="47" className="seal__outer" />
      <circle cx="50" cy="50" r="27" className="seal__inner" />
      <text className="seal__ring">
        <textPath href={`#${ring}`}>KIRAYA ✶ RENT AGREEMENT ✶ CHECKED ✶</textPath>
      </text>
      <text x="50" y="58" textAnchor="middle" className="seal__k">K</text>
    </svg>
  )
}

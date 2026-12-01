import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { analyzeSync } from '../engine/analyze'
import type { Finding } from '../engine/types'
import { CHUNK_BY_ID } from '../kb/statutes'
import { SAMPLES } from '../samples'
import { Icon } from './Icon'
import { citeLabel } from '../lib/contexts'
import { StampPaper } from './StampPaper'
import { useT } from '../i18n'
import { findingText } from '../i18n/findings'

const PICK = ['essential.cutoff', 'notice.asymmetric', 'holdover.steep', 'deposit.painting']
const EASE = [0.16, 1, 0.3, 1] as const

/** The product doing its job: the real engine run on the Mumbai sample, played back. */
export function HeroDemo() {
  const reduce = useReducedMotion()
  const { t, lang } = useT()
  const [run, setRun] = useState(0)
  const { rows, verdict, report } = useMemo(() => {
    const sample = SAMPLES.find((s) => s.id === 'mumbai-licence')!
    const r = analyzeSync({ text: sample.text })
    const rows = PICK.map((id) => r.findings.find((f) => f.ruleId === id))
      .filter((f): f is Finding => !!f && !!f.clauseId)
      .map((f) => ({ f, clause: r.clauses.find((c) => c.id === f.clauseId)! }))
      .sort((a, b) => a.clause.index - b.clause.index)
    return { rows, verdict: r.counts, report: r }
  }, [])

  const base = reduce ? 0 : 0.35
  const step = reduce ? 0 : 0.55
  const tx = (i: number) => ({ duration: reduce ? 0 : 0.5, delay: base + i * step, ease: EASE })

  return (
    <div className="demo" key={run}>
      <StampPaper serial="IN-MH 2026 0471 8820" state={t('Maharashtra')} compact>
        <p className="demo__doc-title">{t('Leave and licence agreement')}</p>
        <ol className="demo__clauses">
          {rows.map(({ f, clause }, i) => {
            const text = clause.text.replace(/^\s*\d{1,2}\.\s*/, '')
            const at = f.quote ? text.toLowerCase().indexOf(f.quote.toLowerCase()) : -1
            const clip = (s: string) => (s.length > 70 ? `${s.slice(0, 70).trimEnd()}…` : s)
            const before = at >= 0 ? clip(text.slice(Math.max(0, at - 70), at)) : clip(text)
            const quote = at >= 0 ? text.slice(at, at + f.quote!.length) : ''
            return (
              <motion.li key={f.id} className="demo__clause" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ ...tx(i), delay: (reduce ? 0 : 0.1) + i * (reduce ? 0 : 0.12) }}>
                <span className="demo__num num">{clause.label}</span>
                <p className="demo__text">
                  {at > 70 ? '…' : ''}
                  {before}
                  {quote && (
                    <motion.mark className={`demo__hl demo__hl--${f.severity}`} initial={{ backgroundSize: '0% 100%' }} animate={{ backgroundSize: '100% 100%' }} transition={tx(i)}>
                      {quote}
                    </motion.mark>
                  )}
                </p>
                <motion.div className={`demo__note demo__note--${f.severity}`} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ ...tx(i), delay: base + i * step + (reduce ? 0 : 0.2) }}>
                  <span className={`sev sev--${f.severity}`}>{t(f.severity === 'red' ? 'Fix' : 'Negotiate')}</span>
                  <span className="demo__note-title">{findingText(f, report, lang).title}</span>
                  {f.citations[0] && <span className="demo__cite">{citeLabel(CHUNK_BY_ID[f.citations[0]])}</span>}
                </motion.div>
              </motion.li>
            )
          })}
        </ol>
        <motion.p
          className="stamp stamp--negotiate demo__stamp"
          initial={{ opacity: 0, scale: reduce ? 1 : 1.6, rotate: reduce ? -6 : -14 }}
          animate={{ opacity: 1, scale: 1, rotate: -6 }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18, delay: base + rows.length * step + 0.1 }}
        >
          {t('Fix first')}
        </motion.p>
        <motion.p className="demo__tally" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : base + rows.length * step + 0.4 }}>
          {t('{r} to fix, {a} to negotiate, {g} fair', { r: verdict.red, a: verdict.amber, g: verdict.green })}
        </motion.p>
      </StampPaper>
      {!reduce && (
        <button type="button" className="demo__replay" onClick={() => setRun((n) => n + 1)}>
          <Icon name="replay" size={14} /> {t('Replay')}
        </button>
      )}
    </div>
  )
}

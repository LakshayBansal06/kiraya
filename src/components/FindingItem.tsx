import { AnimatePresence, motion } from 'motion/react'
import { forwardRef, useState } from 'react'
import { REPO } from '../lib/constants'
import type { Finding, Report, RetrievedChunk } from '../engine/types'
import { getVote, issueUrl, setVote } from '../lib/feedback'
import { citeLabel, copyText, SEV_LABEL, useOpenProvision, useToast } from '../lib/contexts'
import { CiteChip } from './LawDrawer'
import { Icon } from './Icon'
import { useT } from '../i18n'
import { findingText } from '../i18n/findings'
import { provisionTitle } from '../i18n/provisions'

const VIA_LABEL = { bm25: 'keyword', dense: 'meaning', topic: 'topic' } as const


interface Props {
  report: Report
  finding: Finding
  related: RetrievedChunk[]
  active: boolean
  onSelect: () => void
  clauseLabel: string | null
}

export const FindingItem = forwardRef<HTMLLIElement, Props>(function FindingItem({ report, finding: f, related, active, onSelect, clauseLabel }, ref) {
  const open = useOpenProvision()
  const toast = useToast()
  const { t, lang } = useT()
  const text = findingText(f, report, lang)
  const [vote, setVoteState] = useState(() => getVote(report.id, f.id))
  const castVote = (v: 'right' | 'wrong') => {
    const next = vote === v ? null : v
    setVote(report.id, f.id, next)
    setVoteState(next)
    if (next === 'right') toast(t('Thanks. Noted on this device.'))
  }
  return (
    <motion.li
      ref={ref}
      variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
      className={`finding finding--${f.severity} ${active ? 'is-active' : ''}`}
    >
      <button type="button" className="finding__head" aria-expanded={active} onClick={onSelect}>
        <span className={`sev sev--${f.severity}`}>{t(SEV_LABEL[f.severity])}</span>
        {clauseLabel && /^\d/.test(clauseLabel) && <span className="finding__where">{t('Clause {n}', { n: clauseLabel.replace(/\.$/, '') })}</span>}
        <span className="finding__title">{text.title}</span>
        <Icon name="chevron" size={16} />
      </button>
      <AnimatePresence initial={false}>
        {active && (
          <motion.div
            className="finding__body"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {f.quote && <p className="finding__quote">“{f.quote}”</p>}
            <p className="finding__detail">{text.detail}</p>
            {text.ask && (
              <div className="ask">
                <p className="ask__label">{t('Ask for')}</p>
                <p className="ask__text">{text.ask}</p>
                <button
                  type="button"
                  className="btn btn--quiet btn--xs ask__copy"
                  onClick={async () => toast((await copyText(text.ask!)) ? t('Copied the suggested wording') : t('Could not copy; select the text instead'), 'ok')}
                >
                  <Icon name="copy" size={14} /> {t('Copy')}
                </button>
              </div>
            )}
            {f.citations.length > 0 && (
              <div>
                <p className="label">{t('Rests on')}</p>
                <div className="cites">{f.citations.map((c) => <CiteChip key={c} id={c} />)}</div>
              </div>
            )}
            {related.length > 0 && (
              <div className="finding__related">
                <p className="label">{t('Also retrieved')}</p>
                <ul>
                  {related.map((h) => (
                    <li key={h.chunk.id}>
                      <button type="button" className="linkish" onClick={() => open(h.chunk.id)}>
                        <span className="cite-code">{citeLabel(h.chunk)}</span> {provisionTitle(h.chunk, lang)}
                      </button>
                      <span className="via">{t('found by {v}', { v: h.via.map((v) => t(VIA_LABEL[v])).join(t(' and ')) })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {f.severity !== 'info' && (
              <div className="vote">
                <span className="vote__q">{t('Was this flag right?')}</span>
                <button type="button" className="vote__btn" aria-pressed={vote === 'right'} onClick={() => castVote('right')} aria-label={t('Yes, this flag is right')}>
                  <Icon name="thumbUp" size={16} />
                </button>
                <button type="button" className="vote__btn" aria-pressed={vote === 'wrong'} onClick={() => castVote('wrong')} aria-label={t('No, this flag is wrong')}>
                  <Icon name="thumbDown" size={16} />
                </button>
                {vote === 'wrong' && (
                  <a className="vote__report" href={issueUrl(REPO, report, f)} target="_blank" rel="noreferrer">
                    {t('Tell the project')} <Icon name="external" size={14} />
                  </a>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
})

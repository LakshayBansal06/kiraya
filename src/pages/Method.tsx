import { Link } from 'react-router-dom'
import { CLAUSE_RULES } from '../engine/rules'
import { KB_SNAPSHOT, STATUTES } from '../kb/statutes'
import { usePageMeta } from '../lib/meta'
import { useT } from '../i18n'

const STAGES = [
  { n: '01', name: 'Read', what: 'PDF text layers with pdf.js, scanned pages and photos with Tesseract OCR, Word files with Mammoth. All in the browser; nothing is uploaded.' },
  { n: '02', name: 'Segment', what: 'Split into clauses by numbering, ordinal words and headings, keeping character offsets so every flag points at its exact words.' },
  { n: '03', name: 'Extract', what: 'Pull out rent, deposit, term, lock-in, each party’s notice and the increase formula, parsing Indian money (“₹1,50,000/-”, “Rupees Two Lakhs”) and durations written in words.' },
  { n: '04', name: 'Check', what: `${CLAUSE_RULES.length} clause rules and whole-agreement checks test the text against the state’s law. Each rule names the provisions it rests on.` },
  { n: '05', name: 'Retrieve', what: 'For every finding and every question: BM25 over a legal-synonym index, MiniLM embeddings run on your device, and the clause topic, fused by reciprocal rank and filtered to the property’s state.' },
  { n: '06', name: 'Answer', what: 'Questions are answered two ways: instantly from the findings and the law, or by a small open model (Qwen2.5) on your own GPU. Every model answer cites provision ids; unknown ids are dropped.' },
]

export default function Method() {
  usePageMeta('How it works', 'How Kiraya reads a rent agreement: OCR, clause segmentation, deterministic rules, state-filtered hybrid retrieval and free on-device answers.')
  const { t, lang } = useT()
  const primary = STATUTES.filter((c) => c.verification === 'primary').length
  const reviewed = STATUTES.filter((c) => c.review).length
  return (
    <div className="container page">
      {lang === 'hi' && <p className="lang-note" lang="hi">{t('This page is in English: it describes how the system is built and measured.')}</p>}
      <header className="page__head">
        <h1>How Kiraya reads an agreement.</h1>
        <p className="lead">Rules decide, retrieval explains, a language model only answers questions.</p>
      </header>

      <ol className="stages">
        {STAGES.map((s) => (
          <li key={s.n} className="stage">
            <span className="stage__n num">{s.n}</span>
            <h2 className="stage__name">{s.name}</h2>
            <p className="stage__what">{s.what}</p>
          </li>
        ))}
      </ol>

      <section className="method-cols" aria-label="Design choices and limits">
        <div>
          <h2 className="bench-h">Why rules decide</h2>
          <p>A risk label that changes between runs is useless for a contract. The verdict comes from rules that can be read, tested and benchmarked; a learned classifier was tried beside them and lost (<Link to="/benchmark">see the benchmark</Link>).</p>
        </div>
        <div>
          <h2 className="bench-h">The law it knows</h2>
          <p>{STATUTES.length} provisions as of {KB_SNAPSHOT}, each a plain-language paraphrase linked to its section. {primary} were checked against the text of the Act; the rest against court rulings, and are marked so. {reviewed ? `${reviewed} have been reviewed by a lawyer.` : 'None has yet been reviewed by a lawyer; every provision shows its review status, and the project asks for reviewers.'}</p>
        </div>
        <div>
          <h2 className="bench-h">What it does not do</h2>
          <p>It covers residential agreements in three states. It does not compute stamp duty or read case law. It gives legal information, not advice; for a high-value or disputed tenancy, take the report to a lawyer.</p>
        </div>
      </section>
    </div>
  )
}

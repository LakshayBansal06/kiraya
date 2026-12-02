# Kiraya

**Read the rent agreement before you sign.** Kiraya checks an Indian rental agreement clause by clause against the tenancy law of the state the flat is in (Maharashtra, Karnataka or Delhi, plus central law) and ties every flag to a cited section. It is free, needs no account, and runs entirely in your browser.

**Live:** https://lakshaybansal06.github.io/kiraya/

![Kiraya home page: an agreement on Indian e-stamp paper, risky clauses highlighted, margin notes citing the law](docs/home.png)

## Why it is different

Most AI agreement checkers paste the document into a chatbot and show its opinion. Kiraya separates the jobs:

- **Rules decide the verdict.** Eighteen clause rules and a set of whole-agreement checks produce every red, amber and green flag. The same agreement always gets the same answer, and every rule is tested.
- **Retrieval explains it, and stays inside your state.** Hybrid search (BM25, on-device MiniLM embeddings and the clause topic, fused by reciprocal rank) finds the provisions behind each flag. It is filtered to the property's state *before* ranking, so a Delhi agreement is never answered with a Maharashtra section.
- **A language model only answers questions, and it is free.** A small open model (Qwen2.5 via WebLLM) runs on the reader's own GPU. Answers are grounded in the retrieved passages and must cite provision ids; ids that are not in the knowledge base are dropped before display. An instant mode that needs no AI at all sits beside it.
- **It is measured, honestly.** There is an open benchmark with a held-out set written after the rules were frozen. A learned classifier was tried against the rules, and it lost; the results are published.
- **Nothing is uploaded.** PDFs, scans, phone photos and Word files are read in the browser. There is no server.

## What it does

| | |
| --- | --- |
| **Reads anything** | Text PDFs (pdf.js), scanned PDFs and phone photos (Tesseract OCR), Word (Mammoth), pasted text. Drop a file anywhere on the page. |
| **Finds the clauses** | Numbered, ordinal (“FIRSTLY”) and heading-style clauses, with character offsets for exact highlighting. |
| **Extracts the key terms** | Rent, deposit (and how many months of rent it is), term, lock-in, each side’s notice, the increase formula. Parses `Rs. 1,50,000/-`, `Rupees Two Lakhs Only` and `11 (Eleven) months`. |
| **Flags risk** | Fix before signing, Negotiate, or Fair. Every flag comes with the exact words that triggered it and suggested replacement wording. |
| **Knows which law applies** | Maharashtra registration for every leave and licence (MRC Act s. 55) and the bar on cutting supplies (s. 29); the Delhi Rent Control Act’s ₹3,500 threshold (s. 3(c)), so its sections are never cited for a ₹28,000 flat; the Karnataka Rent Act exclusions. |
| **Shows its sources** | Each citation opens the provision: a plain-language paraphrase, how it was checked, and a link to the exact section. |
| **Answers questions** | Instant (no AI at all) or on-device Qwen2.5. Both free. |
| **Drafts the ask** | Copy or download a polite request letter listing every change, clause by clause. |
| **Speaks Hindi** | One tap switches the whole interface, the findings, the questions to ask and the request letter to Hindi. Questions can be typed in Hindi: a legal glossary maps them onto the English law for retrieval. The law itself stays in the original English, as it is the authoritative text. |
| **Works offline** | Installable as an app. After one visit it opens, and checks PDFs, Word files and pasted text, without a connection. Scanned pages and photos need one first, to fetch the OCR data. The optional on-device model asks the browser for persistent storage, so it is less likely to be evicted when space runs low. |
| **Learns from mistakes** | “Was this flag right?” on every finding. A wrong flag can be sent as a pre-filled GitHub issue, so real disagreements grow the benchmark. |

![Report page: verdict stamp, key terms with a deposit gauge, the agreement on stamp paper and the findings rail](docs/report.png)

## Architecture

```mermaid
flowchart LR
  A[PDF / scan / photo / DOCX] -->|pdf.js · Tesseract · Mammoth| B[Plain text]
  B --> C[Segmenter<br/>clauses + offsets]
  C --> D[Fact extractor<br/>money, durations, parties]
  C --> E[Topic classifier]
  D & E --> F[Rule engine<br/>18 clause rules + document checks]
  F --> G[Findings<br/>severity · quote · ask · citations]
  KB[(40 provisions<br/>central · MH · KA · DL · Model Act)] --> H{Hybrid retriever<br/>state-filtered}
  G --> H
  H -->|BM25| I[Reciprocal rank fusion]
  H -->|MiniLM, Web Worker| I
  H -->|clause topic| I
  I --> R[Report]
  R --> Q{Ask}
  Q -->|instant| X[Extractive answer]
  Q -->|free, on-device| L[Qwen2.5 via WebLLM<br/>retrieved passages only]
```

## Benchmark

Run `npm run eval` to reproduce. [`eval/RESULTS.md`](eval/RESULTS.md) lists every held-out miss, as does the Benchmark page in the app.

**How the sets were made**

- **Dev, 90 clauses.** The rules were written and tuned against these. The set includes the first held-out set, which was moved into dev once its errors had been inspected.
- **Held out, 60 clauses.** Written after that, before any further rule change, and never used for tuning. One label was corrected after review; the file records which one and why.
- **The caveat.** The same person wrote the rules and both sets, so expect lower accuracy on real agreements.

**Clause risk, held-out set.** A “flag” means red or amber, i.e. the clause needs attention.

| System | Risk level right | Macro-F1 | Red precision | Red recall | Flag precision | Flag recall |
| --- | --- | --- | --- | --- | --- | --- |
| **Rules** | **98.3%** | **97.9%** | 100% | 100% | 100% | 100% |
| kNN on MiniLM embeddings | 60% | 57% | 66.7% | 83.3% | 66.7% | 85.7% |
| Ensemble (rules, then kNN) | 96.7% | 96.5% | 100% | 100% | 97.2% | 100% |

The learned classifier votes with the nearest labelled dev clauses. With 90 examples it is far behind the rules. Letting it add amber flags where the rules are silent (thresholds chosen on dev only) cost 1.6 points, so the app keeps rules in charge.

**Retrieval, 36 legal questions**

| Mode | Recall@3 | MRR@10 | Hit@1 |
| --- | --- | --- | --- |
| BM25 | 83.8% | 0.825 | 72.2% |
| Dense (MiniLM) | 83.3% | 0.823 | 72.2% |
| **Hybrid (RRF + topic)** | **93.1%** | **0.922** | **86.1%** |

## The knowledge base

[`src/kb/statutes.ts`](src/kb/statutes.ts) holds 40 provisions (snapshot 2026-12-01). Each one has:

- the act, the section, a plain-language **paraphrase** (never presented as the statute’s own words) and a link to that exact section;
- a `kind`: a statute in force, a Model Tenancy Act benchmark, or market practice (Bengaluru’s ten-month deposits, for example, are custom, not law);
- a `verification` level: `primary` (30 provisions) when the section was checked against the text of the Act, `secondary` when it was checked only against court rulings or commentary.

It covers:

- the Registration Act (ss. 17, 49) and the Stamp Act (s. 35);
- the Transfer of Property Act (ss. 105–108 clause by clause, 111, 116) and the Contract Act (ss. 23, 28, 73, 74);
- the Maharashtra Rent Control Act (ss. 24, 29, 55);
- the Delhi Rent Control Act (ss. 3(c), 5, 6A, 14, 45);
- the Karnataka Rent Act (s. 2(3));
- the Model Tenancy Act, 2021.

**Legal review status:** no provision has yet been reviewed by a lawyer. Every provision shows its review status in the app, and reviewers are credited there once they confirm an entry ([how to review](CONTRIBUTING.md#2-review-the-law-law-students-and-lawyers)).

## Help make it trustworthy

The engineering is finished. What is missing now is evidence, and only people can supply it:

| What is needed | How | Status |
| --- | --- | --- |
| Real agreements | In any report, choose **Contribute to the benchmark**. The text is anonymised on your device (names, addresses, phone, PAN, Aadhaar, PIN), you correct the labels, then submit. | 0 collected; scored separately on the Benchmark page once any arrive |
| Legal review | A law student or lawyer checks provisions against the Act, using a [checklist](CONTRIBUTING.md). | 0 of 40 reviewed |
| Wrong flags | Use **Was this flag right?** on any finding. | Pre-filled GitHub issue |

## Quality

| Check | Command |
| --- | --- |
| Lint, zero warnings | `npm run lint` |
| Types | `npx tsc -b` |
| 41 unit tests: parsers, segmentation, rules on all samples, state-filtered retrieval, grounded answers, the on-device safety net, the anonymiser, the classifier, persistent storage, and Hindi coverage of every rule and provision | `npm test` |
| 37 end-to-end tests on desktop and phone, including a real PDF upload, an OCR’d photo, the contribution flow, Hindi, deep links and opening offline | `npm run e2e` |
| Accessibility: axe WCAG 2.1 AA on every page, in light and dark | part of `npm run e2e` |
| Lighthouse budgets: performance 0.9, accessibility 0.95, best practices 0.95, SEO 0.9 (currently 99 to 100 on every page) | `npm run lighthouse` after `npm run build` |

All of these run in GitHub Actions on every push, before the site deploys.

![Dark theme](docs/report-dark.png)

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm run check        # lint, types, unit and end-to-end tests
npm run eval         # benchmark; writes src/data/benchmark.json and eval/RESULTS.md
npm run kb:embed     # recompute embeddings after editing statutes.ts or the dev set
npm run build        # build, then pre-render the static pages
```

Pages have real URLs (`/kiraya/law`, `/kiraya/report/…`). The static pages are pre-rendered at build time so they load with content and are indexable; GitHub Pages serves `404.html` for anything else, which hands the path back to the app. Old `#/` links still work.

On Windows, onnxruntime cannot open model files under a path that contains spaces. If `eval` or `kb:embed` fails to load the model, set `KIRAYA_MODEL_CACHE` to a folder without spaces.

## Project layout

```
src/
  engine/      segment, extract, classify, rules, retrieve, knn, analyze (+ tests)
  kb/          statutes.ts, embeddings.json, clause-index.json
  lib/         ingest, embedding and LLM workers, grounding, contexts, storage
  pages/       Home, Report, Law library, Benchmark, How it works, Reports
  components/  stamp paper, hero demo, document view, findings, ask panel, palette
eval/          datasets (dev, held-out, retrieval) and the benchmark runner
e2e/           Playwright and axe tests
```

**Stack:** React 19, TypeScript, Vite, Motion, pdf.js, Tesseract.js, Mammoth, Transformers.js (MiniLM), WebLLM (Qwen2.5). Deployed to GitHub Pages.

## Limits

- It covers residential agreements in three states only, and does not calculate stamp duty.
- Paraphrases can lose nuance. Ten provisions are confirmed only against rulings or commentary, and the app marks which ones.
- Rules catch the patterns they are written for, so unusual drafting can slip past. A clause with no flag has not been approved.
- Small on-device models make mistakes. Every answer shows its citations so you can check them.

**Kiraya provides legal information, not legal advice.** For a high-value or disputed tenancy, take the report to a lawyer.

## License

MIT

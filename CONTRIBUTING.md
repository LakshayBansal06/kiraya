# Contributing to Kiraya

The engineering is done. What would make Kiraya more trustworthy now is evidence, and evidence can only come from people. There are three ways to help, in order of value.

## 1. Contribute a real agreement

The benchmark's clauses were written for the project. Real agreements are the missing piece.

1. Check your agreement on the site.
2. In the report, choose **Contribute to the benchmark**. Names, addresses, phone, PAN and Aadhaar numbers are removed on your device.
3. Correct any label Kiraya got wrong, read every clause once more, and download the `.jsonl` file.
4. Open a [real agreement issue](../../issues/new?template=contribute-agreement.yml) and attach it.

Maintainers append accepted clauses to `eval/data/clauses.real.jsonl`. That split is scored separately on the Benchmark page and is **never used to tune the rules**. Its job is to show how Kiraya does in the real world, even when the answer is less flattering than the synthetic sets.

## 2. Review the law (law students and lawyers)

Each entry in [`src/kb/statutes.ts`](src/kb/statutes.ts) is a plain-language paraphrase of one provision. To review one, open a [legal review issue](../../issues/new?template=legal-review.yml) and check:

- [ ] The act, the section number and the jurisdiction are right, including amendments in force on the snapshot date.
- [ ] The paraphrase states the provision fairly, without overstating what it protects.
- [ ] `kind` is right: binding statute, Model Act benchmark, or market practice.
- [ ] The source link opens that exact section.
- [ ] Every rule in `src/engine/rules.ts` that cites the provision uses it correctly, and its severity (fix, negotiate, fair) is defensible.

Once confirmed, the entry gets a `review` field (`by`, `credential`, `date`). The app then shows the reviewer's credit in place of “Not yet reviewed by a lawyer”.

## 3. Report a wrong flag

Use **Was this flag right?** on any finding in a report. It opens a pre-filled [wrong flag issue](../../issues/new?template=wrong-flag.yml).

## For code changes

```bash
npm install
npm run check      # lint, types, unit tests, end-to-end and accessibility tests
npm run eval       # benchmark
```

If you change the rules, run `npm run eval` and commit the new `eval/RESULTS.md`. A change that improves dev and hurts the held-out set is overfitting, not a fix.

# Benchmark results

Generated 2026-12-01 by `npm run eval`. Knowledge base: 40 provisions (30 checked against the Act text).

"Flag" means red or amber: the clause needs attention.

## Held-out test set (v2, never used for tuning)

| System | Clauses | Severity acc. | Macro-F1 | Red precision | Red recall | Flag precision | Flag recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rules | 60 | 98.3% | 97.9% | 100% | 100% | 100% | 100% |
| kNN classifier (MiniLM) | 60 | 60% | 57% | 66.7% | 83.3% | 66.7% | 85.7% |
| Ensemble (rules + kNN) | 60 | 96.7% | 96.5% | 100% | 100% | 97.2% | 100% |

Topic accuracy (rules): 93.3%. Right citation among the rule's citations: 97.8%.

## Real agreements (contributed, anonymised)

None collected yet. Use “Contribute to the benchmark” in any report.

## Dev set (rules tuned here; kNN scored leave-one-out)

| System | Clauses | Severity acc. | Macro-F1 | Red precision | Red recall | Flag precision | Flag recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rules | 90 | 98.9% | 98.4% | 100% | 100% | 100% | 100% |
| kNN classifier (MiniLM) | 90 | 40% | 33.7% | 52.6% | 47.6% | 63.1% | 71.9% |
| Ensemble (rules + kNN) | 90 | 97.8% | 97.1% | 100% | 100% | 98.3% | 100% |

Ensemble policy chosen on dev: kNN may add an amber flag only when the rules are silent, vote confidence ≥ 0.5 and nearest similarity ≥ 0.8.

## Retrieval

| Mode | Recall@3 | MRR@10 | Hit@1 |
| --- | --- | --- | --- |
| bm25 | 83.8% | 0.825 | 72.2% |
| dense | 83.3% | 0.823 | 72.2% |
| hybrid | 93.1% | 0.922 | 86.1% |

## Held-out errors (rules)

- **v003** expected `green/deposit`, got `none/refund`: The Tenant shall keep with the Landlord a refundable security of one month's rent.
- **v033** expected `none/eviction`, got `none/-`: Possession, if not handed over, shall be recovered by the landlord through due process of law.
- **v057** expected `red/deposit`, got `red/refund`: The advance of Rs. 20,000 shall not be refunded to the tenant under any circumstance.
- **v058** expected `none/notice`, got `none/registration`: All notices under this agreement shall be in writing and sent by registered post or email.

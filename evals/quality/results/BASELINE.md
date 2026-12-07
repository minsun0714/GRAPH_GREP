# Generation quality baseline

Generated 2026-12-07T05:06:02.719Z
Dataset SHA-256: `58d56417c48fe8e80e0238c422af0d02962a482d4b62a94190404b8b64d066ad`

Structural proxies only. Semantic judgment is recorded separately; execution success is not a quality pass.

| Mode | Completed / selected | Structural pass | Execution failures | Calls | Input tokens | Output tokens | Estimated USD | Cleanup |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| faults | 3/3 | 3 | 0 | 0 | 0 | 0 | 0.000000 | all removed |
| fixed | 17/17 | 8 | 0 | 40 | 23751 | 15575 | 0.012908 | all removed |
| live | 17/17 | 9 | 0 | 58 | 42821 | 30285 | 0.134259 | all removed |

## faults
Artifact: [2026-12-07T04-55-00-726Z-faults-cbd6c5.json](2026-12-07T04-55-00-726Z-faults-cbd6c5.json)

| Case | Result | Failing checks / error | Uncited wiki sections |
| --- | --- | --- | --- |
| failure-extraction-timeout | structural-pass |  | 0 |
| failure-wiki-timeout | structural-pass |  | 0 |
| failure-duplicate-delivery | structural-pass |  | 0 |

No expectation updates were made from these outputs. Uncited sections and unexpected relations require semantic review. Token cost excludes unknown usage on failed calls and is not an invoice.

## fixed
Artifact: [2026-12-07T04-58-45-643Z-fixed-4f9067.json](2026-12-07T04-58-45-643Z-fixed-4f9067.json)

| Case | Result | Failing checks / error | Uncited wiki sections |
| --- | --- | --- | --- |
| basic-rag-overview | structural-fail | expectedRelations | 1 |
| basic-embedding | structural-pass |  | 2 |
| basic-db-index | structural-fail | expectedRelations | 2 |
| basic-closure | structural-fail | expectedRelations | 3 |
| basic-event-loop | structural-pass |  | 2 |
| basic-idempotency | structural-pass |  | 0 |
| alias-vector-db | structural-pass |  | 3 |
| alias-react-js | structural-pass |  | 2 |
| alias-frontend-korean | structural-pass |  | 1 |
| alias-hashmap | structural-fail | expectedRelations | 4 |
| cumulative-rag-retrieval | structural-fail | expectedRelations | 0 |
| cumulative-transaction-acid | structural-fail | requiredConcepts, wikiProduced, completed | 0 |
| cumulative-closure-scope | structural-fail | expectedRelations | 1 |
| cumulative-embedding-cosine | structural-fail | citationIntegrity, completed | 4 |
| misconception-rag-retraining | structural-pass |  | 4 |
| misconception-js-single-thread | structural-pass |  | 2 |
| misconception-dict-vs-hashtable | structural-fail | expectedRelations | 4 |

No expectation updates were made from these outputs. Uncited sections and unexpected relations require semantic review. Token cost excludes unknown usage on failed calls and is not an invoice.

## live
Artifact: [2026-12-07T04-58-48-486Z-live-96f78b.json](2026-12-07T04-58-48-486Z-live-96f78b.json)

| Case | Result | Failing checks / error | Uncited wiki sections |
| --- | --- | --- | --- |
| basic-rag-overview | structural-fail | expectedRelations | 2 |
| basic-embedding | structural-pass |  | 1 |
| basic-db-index | structural-fail | expectedRelations, wikiProduced, completed | 0 |
| basic-closure | structural-fail | expectedRelations | 0 |
| basic-event-loop | structural-pass |  | 2 |
| basic-idempotency | structural-pass |  | 0 |
| alias-vector-db | structural-pass |  | 4 |
| alias-react-js | structural-pass |  | 2 |
| alias-frontend-korean | structural-pass |  | 1 |
| alias-hashmap | structural-fail | expectedRelations | 2 |
| cumulative-rag-retrieval | structural-fail | expectedRelations | 0 |
| cumulative-transaction-acid | structural-fail | requiredConcepts, wikiProduced, completed | 0 |
| cumulative-closure-scope | structural-fail | expectedRelations | 2 |
| cumulative-embedding-cosine | structural-fail | requiredConcepts, wikiProduced, completed | 0 |
| misconception-rag-retraining | structural-pass |  | 2 |
| misconception-js-single-thread | structural-pass |  | 2 |
| misconception-dict-vs-hashtable | structural-pass |  | 1 |

No expectation updates were made from these outputs. Uncited sections and unexpected relations require semantic review. Token cost excludes unknown usage on failed calls and is not an invoice.

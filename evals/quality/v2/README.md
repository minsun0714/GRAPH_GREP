# Evaluator 2.0.0 (frozen dataset 1.0.0)

No frozen expectations, rubric, historical runs, or production prompts are edited.
Use `EVAL_VERSION=2 EVAL_ENV_DIR=/path/to/local/config node scripts/run-quality-eval.mjs validate|faults|fixed|live`.
The optional environment directory is loaded in-process with @next/env; no secrets are copied or printed. Local DB guard and existing provider/budget controls remain active.
Results go exclusively to `evals/quality/v2/results/`. One full fixed and one full live run constitute comparative before. Do not use the legacy summary script: it overwrites the historical BASELINE.md.

## Pre-run changes and rationale
- Case-scoped Index ↔ Database Index (already in frozen requiredConcepts) and Transaction ↔ Database Transaction (DB/ACID context). Applied consistently to required concepts, duplicates, target selection, relation endpoints. No global fuzzy matching or model judge.
- Each turn records expected/expanded names, candidate IDs/names, semantic-review candidates and selection status. Exactly one unambiguous node is required. No first-match fallback, missing nodes remain failures.
- Embedding Vector is NOT automatically Embedding: representation versus process is ambiguous. Such candidates (even if an alias also matches) explicitly mark target selection ambiguous; wiki generation is skipped and structural pass withheld. Human semantic adjudication remains outstanding.
- Isolation Level is NOT Isolation; Hash Function is NOT Hash Table. Relation labels and direction unchanged; directed reversal never accepted.
- Raw invalid citations remain a generation-level failure even when storage safely filters them. This separates persistence safety from generation/source quality; valid stored IDs do not prove claim support.
- Added product diff/worker hashes and evaluator version. v1 runner/schema/telemetry and all old output remain intact. Cleanup is asserted, not just logged.

These changes are informed by initial observations, not independent held-out validation. v1/v2 scores are not directly comparable. Future after must use the same v2 evaluator, dataset, model, limits and one repetition per mode. No generation-quality after is authorized yet.

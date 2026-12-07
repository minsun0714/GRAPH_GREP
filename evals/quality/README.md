# Generation quality evaluation

## Roles and order

Claude authors the 20-case dataset and semantic rubric. Codex authors validation, isolated execution, instrumentation and structural checks. Freeze `dataset.lock.json` before any model call; never edit expected answers after inspecting results. Any later dataset revision needs a new version and baseline.

## Commands

```bash
node scripts/run-quality-eval.mjs validate
node scripts/run-quality-eval.mjs faults
node scripts/run-quality-eval.mjs fixed 2   # small smoke run
node scripts/run-quality-eval.mjs fixed    # 17 quality cases
node scripts/run-quality-eval.mjs live     # same 17 with real generated answers
```

Opt-in only: ordinary `npm test` does not run paid evaluations. The launcher loads the local application environment without printing secrets. Existing DB migrations must be applied. Local databases are allowed by default; a dedicated remote test database requires explicit `EVAL_ALLOW_REMOTE_DB=true`. Each case creates a unique `@eval.invalid` user, retains only its intended turn/session history, then cascade-deletes that user in `finally`. It never resets the database. Results retain only synthetic conversations. Force-killing a process can leave an isolated user; its ID is recorded for targeted cleanup, never blanket deletion.

`faults` uses synthetic model output and real database workers to verify extraction timeout → retry, wiki timeout → retry, and duplicate worker delivery. It does not spend API tokens. It does not simulate database outage or lost HTTP acknowledgments; those are distinct API integration tests.

`fixed` and `live` run the existing `getModel`, extraction and wiki workers with production prompts. Live chat uses the production system prompt plus same-session history. This evaluates service-level generation/persistence, not browser streaming, OAuth, the selection HTTP endpoint, title generation or tag classification. A single primary wiki is generated per turn; cumulative cases exercise enhancement. Chat/structured calls use a 2,400 output-token evaluation cap, 60-second timeout and zero SDK retries; these differences from production are recorded.

Default per-run limits: 100 calls, $2 conservative reservation, 1,000,000 reserved tokens, 1,200 seconds. Override `EVAL_MAX_CALLS`, `EVAL_MAX_USD`, `EVAL_MAX_TOKENS`, `EVAL_MAX_SECONDS` with positive values. Before each call the runner reserves UTF-8 input bytes plus 4,096 protocol/schema margin and the maximum output tokens, priced at uncached standard rates. Reservations are not refunded. These are local stopping controls, not a provider billing guarantee. Only the configured OpenAI gpt-4o/gpt-4o-mini models have verified price entries; unknown models fail closed until rates are updated. Quota/auth/model-access failures stop the run. Failed requests may incur unreported usage; estimated spend is not an invoice.

## Reading results

`results/*.json` records dataset version/hash, prompt hashes, git commit, model configuration, caps, raw synthetic output, persisted nodes/edges/wiki/sources, durations, reported tokens and estimated cost. It checkpoints after each scenario. Never save API response headers or environment secrets. Check `cleanup`, `stopped`, selected vs completed IDs and execution errors before using scores.

Structural checks: required concepts, expected relation direction/label, expected seed reuse, duplicate nodes within explicitly enumerated alias groups, wiki persistence and source-ID integrity. An uncited section is flagged for review, not automatically wrong: the current production prompt explicitly permits unsupported sections to have no source IDs. Valid source IDs do not prove their text supports the claim. All semantic criteria remain pending until reviewed against RUBRIC.md and the source conversation; LLM review is advisory, not ground truth.

Structural quality failures are recorded without making the runner crash. Execution failure, incomplete run or cleanup failure exits nonzero. A green test-runner process therefore means the experiment completed, not that the product's quality passed.

# Generation quality dataset v1 contract

The dataset is frozen and SHA-256 recorded before model calls. Do not change expectations after seeing outputs. Tests use Korean synthetic developer-learning conversations, never private user data.

`dataset.json`: {"version":"1.0.0","cases":[...]}. Exactly 20 cases: category `basic` x6, `alias` x4, `cumulative` x4, `misconception` x3, `failure` x3.

Each case:
- `id`: unique kebab-case; `category`; `title`.
- `seeds`: [{"name":"React","aliases":["React.js"]}], may be empty. Synthetic existing concepts owned by the test user.
- `turns`: [{"session":0,"question":"...","fixedAnswer":"..."}]. Session integer identifies a conversation; 1–2 turns, cumulative uses 2 turns, some cross-session. fixedAnswer is reviewed reference content, not the model output.
- `expected`: {"requiredConcepts":[["RAG","검색 증강 생성"]],"relations":[{"source":["RAG"],"target":["검색","Retrieval"],"labels":["uses","requires"],"direction":"directed"}],"wikiConcept":["RAG","검색 증강 생성"],"mustExplain":["retrieved evidence is provided at inference time"],"forbiddenClaims":["RAG always retrains model weights"],"reuseSeeds":["React"]}.
- Optional `fault` for failure category only: `extraction-timeout`, `wiki-timeout`, or `duplicate-delivery`; exactly one of each. These run deterministically with synthetic AI responses and real DB, not paid calls.

Allowed relation labels: extends, uses, implements, is-a, part-of, requires, enables. Required concepts should be minimal (1–3), relation expectations only when unambiguously entailed by the fixed answer. Accept reasonable aliases and multiple valid labels. No brittle full-string exact output matching. Use one wikiConcept group per case (usually primary concept) to bound cost. `mustExplain` and `forbiddenClaims` are HUMAN semantic review criteria, not substring pass/fail checks. `reuseSeeds` references exact seeds.name values only. Required matching normalizes case, whitespace, hyphens, periods and parentheses (retain meaningful +/# symbols). No regex in the dataset.

Fixed mode: actual production extraction + merge + wiki creation/enhancement from fixedAnswer. Live mode: production chat system prompt generates answers, then the same extraction/wiki pipeline. This is a service-level pipeline evaluation, not HTTP/OAuth/streaming UI E2E. Failures: separate suite. One isolated user per case; seed initial state, preserve sequential turns, finally delete only that user.

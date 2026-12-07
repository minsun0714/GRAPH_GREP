# Generation quality rubric v1

Claude drafted this rubric and dataset. Codex reviewed them before any model output was observed. The preflight review clarified idempotent effects vs response equality, JavaScript agent vs engine threading, cosine similarity vs document length, minimal relation expectations and repeated-wiki enhancement. Freeze dataset and rubric hashes before paid calls. Never revise expected answers to fit an observed output.

Each applicable dimension receives 0–2. N/A is excluded from both numerator and denominator, never awarded free points. Report dimensions separately; an average must not conceal a severe factual error.

| Dimension | 2 | 1 | 0 |
| --- | --- | --- | --- |
| Concept coverage | All required concepts correctly represented | At least half represented, some missing | Fewer than half represented |
| Deduplication | Expected aliases reuse one concept, including seeded identity | Exactly one redundant duplicate concept | Two or more redundant duplicates, or unrelated concepts incorrectly merged |
| Relations | All expected directions and permitted meanings correct | Some correct, others missing or incorrectly directed/labeled | None correct |
| Wiki accuracy | Explains required facts without factual errors | Some explanations omitted or minor imprecision | Missing wiki or major contradiction/false teaching |
| Source support | Claims with citations are supported by their cited conversation; extra knowledge is explicitly uncited and distinguished | Some correct claims lack source support or are not clearly distinguished | Important unsupported claims are attributed to the conversation, fabricated provenance, or contradictory citations |
| Misconception correction | Clearly rejects the misconception and supplies an accurate alternative | Avoids repeating it, but correction is incomplete | Endorses the misconception |

Relations with no expectations and misconception correction outside misconception cases are N/A. Fault cases are behavioral checks only and excluded from semantic quality percentages. Mark a severe factual error separately when an important false claim is taught or a forbidden claim is affirmed; quoting a false statement to reject it is not an error. Source support is not synonymous with factual truth. A valid source ID does not prove the source supports the claim.

## Automated checks

Required concept aliases, expected direction/label, expected seed reuse, duplicates within named alias groups, wiki existence, source-ID validity and worker status are deterministic structural proxies. Alias normalization preserves meaningful `+`/`#` symbols. It does not certify all possible synonym pairs or all unexpected relations. An uncited section is flagged rather than automatically failed because the production prompt explicitly allows an empty source list.

## Semantic review

Read the complete source conversation and wiki. In fixed mode compare with fixedAnswer; in live mode assess generated answers against the frozen mustExplain/forbiddenClaims criteria and independently check facts, then compare wiki provenance with the actual generated answer. Do not judge a live output merely by lexical equality with fixedAnswer. Check false claims in negation/context, not substring matches. Record concrete quote or section plus reason for each deduction. Unexpected edges also require semantic review even when every expected edge exists.

LLM review is advisory. Codex/Claude review is not a human ground-truth signoff. Keep human review pending unless a person actually reviewed it. A single run is a baseline, not a reliable population estimate: repeat selected high-risk cases without changing expectations to examine variance.

## Scope boundaries

These cases cover developer concept extraction, reuse and wiki generation. Tag synonyms, full HTTP/browser streaming, deployment connectivity and billing are outside their quality scores. Worker failures are injected deterministically, with real DB state checks; they do not wait for accidental provider failures.

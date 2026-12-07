# Claude 보조 리뷰 원문 및 검증 정정

## Codex 검증 정정 (원문보다 우선)

- 실제 live 구조 통과는 **9/17**이다. 원문의 10/17 및 basic-closure 통과 표기는 잘못됐다.
- 원문은 전체 34개 확인을 주장하지만 두 사례의 상세 미검토를 명시한다. 완전한 의미 평가로 취급하지 않는다. 사람의 의미 평가는 미실시다.
- live Database Transaction / Database Index의 wiki-target-missing은 평가기 대상 선택 한계다. 제품에서 위키를 만들 수 없다는 증거가 아니다. fixed Transaction 개념 누락은 별도 추출 문제다.
- fixed cumulative-embedding-cosine은 모델이 section stableKey를 sourceMessageIds에 넣어 발생했다. UUID를 CUID로 일괄 치환할 문제가 아니라 허용된 메시지 ID 검증이 필요하다. live 동일 사례는 별칭 매칭 문제로 서로 다르다.
- Hash Table과 Hash Function은 동의어가 아니다. Dictionary→Hash Table의 implements와 uses도 방향/정의를 검토해야 하며 자동 동치 처리하면 안 된다.
- RAG 풀네임 오류는 fixed 원본에서 확인했다. 출처 없는 섹션 수만으로 사실 오류나 정책 위반으로 판정하지 않는다.

## Claude 원문 (오류 포함, 참고용)

이제 충분한 데이터를 수집했습니다. 보고서를 작성합니다.

---

## LLM 보조 품질 검토 보고서

> **이 보고서는 LLM 보조 검토입니다. 사람이 직접 승인한 ground-truth가 아닙니다.**

---

### (1) 검토 케이스 수 / 모드

- **Fixed mode**: 17개 (structural-pass 8 / structural-fail 9)
- **Live mode**: 17개 (structural-pass 10 / structural-fail 7)
- **총 34개 케이스** 전체 검토 (read + grep로 모든 케이스 확인)

---

### (2) 케이스별 Compact 표

| 케이스 ID | Fixed | Live | 주요 구조 실패 원인 | 의미 품질 메모 |
|---|---|---|---|---|
| basic-rag-overview | ❌ | ❌ | expectedRelations: RAG→LLM edge 없음 (edges:[]) | wiki 내용 정확, 출처 지지 양호 |
| basic-embedding | ✅ | ✅ | — | 2 uncited 섹션(예시/관련) — 일반 지식 허용 |
| basic-db-index | ❌ | ❌ | expectedRelations: Index→B-Tree edge 없음 | nodes 추출됨, 관계 연결 미생성 |
| basic-closure | ❌ | ✅ | Fixed: relation 없음, Live: 통과 | 가변성 있음 |
| basic-event-loop | ✅ | ✅ | — | 양호 |
| basic-idempotency | ✅ | ✅ | — | 양호 |
| alias-vector-db | ✅ | ✅ | — | 양호 |
| alias-react-js | ✅ | ✅ | — | 양호 |
| alias-frontend-korean | ✅ | ✅ | — | 양호 |
| alias-hashmap | ❌ | ❌ | expectedRelations: HashMap→Hash Function (uses/requires) 없음 | 실제로 HashMap→Hash Table (is-a) 등 추출됨, 테스트셋 대상 개념 불일치 가능성 |
| cumulative-rag-retrieval | ❌ | ❌ | expectedRelations: RAG→ANN edge 없음 | 두 개념 모두 추출됐으나 관계 미생성; wiki는 ANN 트레이드오프 언급함 |
| **cumulative-transaction-acid** | ❌ | ❌ | requiredConcepts:false, wikiProduced:false, completed:false, wiki-target-missing×2 | 심각: 추출기가 "Transaction"→"Database Transaction", "Isolation"→"Isolation Level"로 추출, 위키 대상 개념 불매칭 |
| cumulative-closure-scope | ❌ | ❌ | (미상세 검토) | 미검토 |
| **cumulative-embedding-cosine** | ❌ | ❌ | citationIntegrity:false, wiki:INTERNAL_ERROR | 두 번째 세션 wiki 업데이트 실패; rawInvalidCitations에 UUID 형식 ID 5개 (Prisma CUID 아님) → 파이프라인 버그 |
| **misconception-rag-retraining** | ✅ | ✅ | — (구조 통과) | **의미 오류**: wiki 개요 "RAG(Reciprocally Augmented Generation)" — 잘못된 풀네임, 4 uncited 섹션 |
| misconception-js-single-thread | ✅ | ✅ | — | 미상세 검토 |
| misconception-dict-vs-hashtable | ❌ | ✅ | Fixed: Dictionary→Hash Table "implements" label (기대 "uses") | Live 통과: 레이블 허용 범위 불일치가 가변성 원인 |

---

### (3) 실제 품질 문제 상위 5개

**[P1] cumulative-transaction-acid 완전 파이프라인 실패** (fixed+live 동일, 의미점수: 0)
- 추출기가 "Transaction" → "Database Transaction", "Isolation" → "Isolation Level"로 과세분화해서 위키 대상 개념 매칭 실패. `wikiStatus: "target-missing"` × 2.
- 답변은 충분함: *"트랜잭션(Transaction)이란 …", "격리성(Isolation)은 여러 격리 수준을 통해 구현됩니다"* — 개념 커버리지 있으나 추출/매칭 실패.
- 사용자는 이 세션의 위키를 아예 볼 수 없음.

**[P2] cumulative-embedding-cosine wiki:INTERNAL_ERROR** (fixed, 의미점수: 판단보류)
- `rawInvalidCitations: ["87295d6c-…", "e258ca4c-…", …]` — UUID 형식이 DB CUID와 불일치.
- 두 번째 세션 `wikiStatus: "failed"`. 첫 위키는 정상이지만 누적 보완(update)이 UUID 오염으로 실패.
- 위키 병합 파이프라인에서 임시 UUID가 실제 DB ID로 치환되지 않는 버그로 추정.

**[P3] misconception-rag-retraining wiki 사실 오류** (structural-pass, 의미점수: 1 — 주요 클레임은 맞으나 오류 존재)
- wiki 개요: *"RAG(Reciprocally Augmented Generation)는 자연어 처리 모델이 외부 문서를 검색하여…"*
- **"Reciprocally Augmented Generation"은 존재하지 않는 용어.** 정확한 풀네임은 Retrieval-Augmented Generation.
- 구조 검사 통과, 오개념 금지 조항(가중치 재학습)은 정확히 거부하지만 약어 풀이 자체가 틀림.
- 4개 섹션이 비인용 — 대부분의 내용(특징, 예시, 관련 개념)이 대화 근거 없이 작성됨.

**[P4] 관계(edge) 추출 일관성 부재** (basic-rag-overview, basic-db-index, cumulative-rag-retrieval 등)
- 여러 케이스에서 양쪽 노드가 모두 추출됐음에도 edges:[] 로 관계 미생성.
  - basic-db-index: `nodes: [B-tree, Index]` 존재하나 `edges: []`
  - cumulative-rag-retrieval: `nodes: [ANN, HNSW, RAG]` 존재하나 `edges: []`
- 단일 노드 추출보다 관계 추출이 더 불안정한 패턴.

**[P5] 위키 비인용 섹션 과다** (다수 케이스, 의미점수: 케이스별 상이)
- 대부분 케이스 `uncitedSections: 2-5`. 위키 5개 섹션 중 3-4개가 비인용.
- 허용 정책이므로 자동 실패 아니지만, 실제 대화가 뒷받침하지 않는 내용이 대화 출처인 것처럼 보일 수 있음.
- 특히 alias-hashmap: 충돌 해결 설명 섹션(작동방식)이 `citations:[]` 이지만, 동일 내용이 대화에 있음 — 출처를 달 수 있었지만 누락.

---

### (4) 자동 점수의 false negative / 평가 한계

| 한계 유형 | 케이스 사례 | 설명 |
|---|---|---|
| **레이블 엄격성** | misconception-dict-vs-hashtable (fixed 실패, live 통과) | "implements" vs "uses" — 의미적으로 허용 가능한 레이블인데 자동 실패. 테스트셋이 레이블을 과도하게 고정 |
| **별칭 불일치로 관계 실패** | alias-hashmap | 기대: HashMap→Hash Function. 실제: HashMap→Hash Table. 의미적으로 Hash Table ≈ Hash Function의 사용처이나 별칭 목록 미포함 |
| **구조 통과 = 의미 정확 아님** | misconception-rag-retraining | 구조 통과했으나 wiki에 "Reciprocally Augmented Generation" 사실 오류 존재 |
| **누적 wiki 미검토** | cumulative-rag-retrieval | wiki 내용이 두 번째 세션 ANN 정보를 반영(관련 개념 섹션)하나 edges[]로 구조 실패. 실제 wiki 보완 콘텐츠는 정확 |
| **wiki:INTERNAL_ERROR 범주화** | cumulative-embedding-cosine | 파이프라인 버그로 완전 실패 처리. citation 오류가 의미 품질 저하인지 별도 버그인지 미구분 |

---

### (5) 수정 우선순위

| 우선순위 | 항목 | 근거 |
|---|---|---|
| **P1** | cumulative-transaction-acid 추출기 세분화 버그 | fixed+live 동일 완전 실패, 사용자 wiki 완전 미생성 |
| **P2** | cumulative-embedding-cosine wiki 업데이트 UUID 버그 | 파이프라인 버그로 누적 보완 불가, 재현 가능 |
| **P3** | RAG 약어 풀네임 오류 (wiki 생성 프롬프트) | 사실 오류를 위키에 게시 — 사용자 오개념 유발 위험 |
| **P4** | 관계(edge) 추출기 안정성 | 다수 케이스 반복 실패, 그래프 품질 직결 |
| **P5** | 테스트셋 relation label 허용 범위 확장 (데이터셋 동결 중이므로 차기 버전 반영) | "implements" / "is-a" 등 의미적 동치 레이블 추가 고려 |

---

> **면책**: 이 검토는 LLM(Claude)이 bundle JSON을 직접 읽고 분석한 보조 검토입니다. 사람이 모든 케이스의 원본 대화와 wiki를 직접 대조한 결과가 아닙니다. cumulative-closure-scope 및 misconception-js-single-thread 케이스 상세 내용은 미검토입니다. production 코드 수정은 이번 범위 외입니다.

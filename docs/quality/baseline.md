# 생성 품질 기준선

## 1. 초기 관측값 — 제품 수정 전 보존

2026-12-07 원본과 SHA-256 대조 완료. **faults 3/3, fixed 8/17, live 9/17은 평가기 오판을 포함한 자동 구조 관측값이며 제품 정확도가 아니다.** 의미 평가나 사람의 승인 결과가 아니다.

각 모드 최종 실행 1회, quality 17개씩(24턴), 장애 3개. smoke 1회(2개) 및 별칭 평가기 결함으로 제외된 fixed/live 각 1회는 비교 분모에서 제외하되 비용에 포함한다.
최종 fixed 40호출 $0.01290765, live 58호출 $0.13425925, faults 0호출 $0. 최종 합계 $0.14716690; 모든 시도 197호출 $0.29336760. 보고된 토큰 기반 추정이며 청구 금액, Claude 비용, 실패 요청 미보고 사용량은 포함하지 않는다.

실제 getModel 및 서비스 worker, 실제 격리 DB 사용자 생성/삭제. 모든 원본 cleanup=true, stopped=false.
핵심 위키만 턴당 1개 생성/보완. 출력 2,400토큰, timeout 60초, SDK retry 0. 실행당 100호출/$2 예약/1,000,000 예약토큰/1,200초, 입력 50,000 bytes 제한. OAuth/HTTP/브라우저 스트리밍/태그/제목 및 DB 장애 검증 아님.
모델 snapshot 고정 없음, 단일 반복·확률적 출력이므로 개선/악화 추론 불가.

### 버전 및 원본

- [faults 원본](../../evals/quality/results/2026-12-07T04-55-00-726Z-faults-cbd6c5.json):
```json
{
  "commit": "7600d8062b3255757087d3881ecad2558bde6eb6",
  "datasetVersion": "1.0.0",
  "datasetHash": "58d56417c48fe8e80e0238c422af0d02962a482d4b62a94190404b8b64d066ad",
  "rubricHash": null,
  "harnessHash": null,
  "promptHashes": {
    "chat": "17f8e936712bbca6a53d801782a604dad4652a99d3951cf7d0ad83618bd6775d",
    "extract": "e869dd9c098012af43f7392b9d8b8ae0b6231a43044e1af27c8f2070317158d8",
    "wiki": "e5aff5b94c0c34cc61b14240aec11870acf8b3751b0cbb180f21e7d758b470ad"
  },
  "provider": "openai",
  "chatModel": "gpt-4o",
  "extractModel": "gpt-4o-mini"
}
```

- [fixed 원본](../../evals/quality/results/2026-12-07T04-58-45-643Z-fixed-4f9067.json):
```json
{
  "commit": "7600d8062b3255757087d3881ecad2558bde6eb6",
  "datasetVersion": "1.0.0",
  "datasetHash": "58d56417c48fe8e80e0238c422af0d02962a482d4b62a94190404b8b64d066ad",
  "rubricHash": "2ef618751b21b8f4c36ad3694097347705e4987ead66fb01a92c4cc54323fd14",
  "harnessHash": "3e1a23dc3e2a1795100db27abf4e8dee01f289ec35fa6c50e826a4550115558e",
  "promptHashes": {
    "chat": "17f8e936712bbca6a53d801782a604dad4652a99d3951cf7d0ad83618bd6775d",
    "extract": "e869dd9c098012af43f7392b9d8b8ae0b6231a43044e1af27c8f2070317158d8",
    "wiki": "e5aff5b94c0c34cc61b14240aec11870acf8b3751b0cbb180f21e7d758b470ad"
  },
  "provider": "openai",
  "chatModel": "gpt-4o",
  "extractModel": "gpt-4o-mini"
}
```

- [live 원본](../../evals/quality/results/2026-12-07T04-58-48-486Z-live-96f78b.json):
```json
{
  "commit": "7600d8062b3255757087d3881ecad2558bde6eb6",
  "datasetVersion": "1.0.0",
  "datasetHash": "58d56417c48fe8e80e0238c422af0d02962a482d4b62a94190404b8b64d066ad",
  "rubricHash": "2ef618751b21b8f4c36ad3694097347705e4987ead66fb01a92c4cc54323fd14",
  "harnessHash": "3e1a23dc3e2a1795100db27abf4e8dee01f289ec35fa6c50e826a4550115558e",
  "promptHashes": {
    "chat": "17f8e936712bbca6a53d801782a604dad4652a99d3951cf7d0ad83618bd6775d",
    "extract": "e869dd9c098012af43f7392b9d8b8ae0b6231a43044e1af27c8f2070317158d8",
    "wiki": "e5aff5b94c0c34cc61b14240aec11870acf8b3751b0cbb180f21e7d758b470ad"
  },
  "provider": "openai",
  "chatModel": "gpt-4o",
  "extractModel": "gpt-4o-mini"
}
```

원본 commit은 기록된 Git HEAD이며 당시 전체 dirty 파일 fingerprint는 없으므로 완전한 코드 재현 증거로 과장하지 않는다. frozen dataset/rubric/lock 및 과거 출력은 변경하지 않는다.
[원본 집계](../../evals/quality/results/BASELINE.md), [원본 해시·전체 시도](../../evals/quality/results/runs-index.json), [Codex 정정](../../evals/quality/results/CLAUDE_REVIEW.md), [측정 계약](../../evals/quality/README.md).

### 확인된 한계
- live Database Index/Database Transaction은 추출되었으나 평가기 위키 대상 선택 실패. 제품 저장 실패가 아님.
- Embedding Vector는 문맥에 한정한 표기 대응 검토 필요. Isolation과 Isolation Level은 자동 동치 금지.
- Hash Table ≠ Hash Function, uses ≠ implements; 관계 방향/레이블을 느슨하게 바꾸지 않는다.
- fixed cumulative-embedding-cosine의 section stableKey 출처 오염은 저장 검증 문제. live 대상 선택 실패와 구별한다.
- RAG 풀네임 사실 오류는 구조 통과에도 존재. 출처 ID 유효성 ≠ 주장 지지. 두 사례 상세 의미 리뷰 미완료.

## 2. 비교용 before — 아직 미측정

Claude 저장 버그 수정 완료 신호 및 회귀 테스트 확인 후 평가기 v2로 fixed/live 각각 전체 1회만 실행한다.
생성 품질 after는 수행하지 않는다. 향후 after도 같은 데이터/평가기/모델/예산/반복 수(모드당 1회)/서비스 범위로 비교해야 한다.
초기 관측값과 비교용 before의 차이는 평가기 변경과 저장 버그 수정 및 모델 변동을 포함하므로 생성 품질 개선 효과가 아니다.


### 비교용 before 완료 — 2026-12-07

위 “아직 미측정”은 초기 보존 시점의 상태다. 이후 Claude ready 확인 → 실제 DB 회귀 13/13 통과 → v2 faults → fixed → live 순서로 완료했다.
**제품은 위키 저장 버그 수정만 반영된 상태이며 생성 품질 after가 아니다.**

| 모드 | 완료/선택 | 자동 구조 통과 | AI 호출 | 입력/출력 토큰 | 추정 USD | 반복 |
|---|---|---|---|---|---|---|
| faults | 3/3 | 3/3 | 0 | 0/0 | 0.00000000 | 1 |
| fixed | 17/17 | 9/17 | 40 | 23650/16013 | 0.01315530 | 1 |
| live | 17/17 | 6/17 | 59 | 43846/31575 | 0.13660405 | 1 |

추가 유료 실행은 fixed/live 전체 각 1회뿐: **99호출, $0.14975935 추정**. smoke/유료 재시도 없음. faults/회귀는 AI mock, 비용 0.
모든 37개 케이스 checkpoint cleanup=true, stopped=false, execution-failed=0. 실제 DB에서 기록된 37개 사용자 ID를 조건으로 재조회하여 잔존 0 확인([cleanup](evidence/cleanup.json)). 모든 위키 job 성공을 뜻하지 않는다: live basic-idempotency는 wiki:INTERNAL_ERROR로 구조 실패에 포함했다.

#### 비교 조건 및 코드 고정
- 평가기 2.0.0, frozen dataset 1.0.0 및 기존 rubric/hash 그대로. 원본 13개 frozen/과거 결과 파일 해시 불변 확인.
- 기존 lib/ai/provider.ts: openai, chat gpt-4o, extract/wiki gpt-4o-mini. snapshot 미고정, 모델 확률 변동 존재.
- 원본 워크스페이스 /Users/minsun/orca/GRAPH_GREP의 로컬 설정을 @next/env로 로드. 키 값/DB 연결 문자열 출력 또는 파일 복사 없음. 로컬 DB만 허용; 사례별 고유 사용자/세션 생성 및 cascade 정리.
- 원본과 동일한 서비스 범위, 턴당 핵심 위키 1개, 출력 2400, timeout 60000ms, SDK retry 0, 실행당 100호출/$2 예약/1,000,000 예약토큰/1200초/입력 50000bytes.
- 명령: EVAL_ENV_DIR=/Users/minsun/orca/GRAPH_GREP EVAL_VERSION=2 node scripts/run-quality-eval.mjs MODE (faults, fixed, live 순서). fixed/live는 limit 미지정으로 17개 전체.
- HEAD 7600d8062b3255757087d3881ecad2558bde6eb6 + [정확한 제품 diff](evidence/wiki-storage-fix.diff), SHA-256 80f2754109b229930d49e48954f0972ff38093808777ef024e3157291bbf2ecb.
- lib/wiki/generate.ts SHA-256 700416a245b0e4825179cdebdbfc4d5fdd54620e0782692849b74dda9ea911d2. 신규 회귀 테스트는 별도 해시 포함. [전체 실행 파일 해시](evidence/before-code-hashes.json). 실행 후 동일성 재검증 완료.
- 세 프롬프트 해시는 초기 원본과 동일. 제품 추출·생성 프롬프트 수정 없음.

#### 원본 및 해시
- [faults 원본](../../evals/quality/v2/results/2026-12-07T05-46-25-116Z-faults-40677b.json): SHA-256 620b3db21704ffc92457cb3ab1bf1b59ebf2d7cdad4947cf1ff3784b8ae0b6a2, harnessHash 463b994ef4ce4f2f63dff54bd9880abb6ed6bd9da52837dff92acb44b639e4ec.
- [fixed 원본](../../evals/quality/v2/results/2026-12-07T05-46-38-960Z-fixed-e35513.json): SHA-256 69fe50656b379a9e0ac53beaafe92ba85fcf5885656a0c31228291ae634b98a3, harnessHash 463b994ef4ce4f2f63dff54bd9880abb6ed6bd9da52837dff92acb44b639e4ec.
- [live 원본](../../evals/quality/v2/results/2026-12-07T05-51-12-270Z-live-ba497b.json): SHA-256 923e5dc8b8d6e6ea8bf6881761208562894718925629e895015890635d8d4fad, harnessHash 463b994ef4ce4f2f63dff54bd9880abb6ed6bd9da52837dff92acb44b639e4ec.

[검증된 비교 집계](../../evals/quality/v2/results/comparative-before-summary.json). 집계기는 정확히 fixed/live 전체 1회씩, 동일 평가기/코드/모델/조건과 완료·cleanup을 검증하고 새 파일만 작성한다.

#### 해석 및 미해결 사항
- **초기 8/17·9/17 → v2 9/17·6/17을 생성 품질 개선/악화로 해석하지 않는다.** 평가기 변경, 저장 수정, 확률적 출력 차이가 함께 있다. 모두 자동 구조 지표이며 제품 정확도가 아니다.
- live Database Index 및 첫 Database Transaction은 올바르게 선택됐다. Transaction 두 번째 턴은 Database Transaction과 Transaction 두 노드가 있어 ambiguous로 명시하고 임의 선택하지 않았다.
- live Embedding Vector는 process/representation 의미 모호성으로 첫 턴 ambiguous. 두 번째 Embedding 생성 성공으로 첫 실패를 지우지 않는다. 모호성 사례 2개를 분모에서 제외하지 않았다.
- fixed Transaction은 활성 대상이 없어 여전히 실패. live frontend seed는 존재하나 현재 세션에 연결되지 않아 재사용/대상 선택 실패. live RAG 대신 Relevance-Augmented Generation이 생성된 것을 별칭으로 인정하지 않았다.
- fixed cumulative-closure-scope에서 원시 잘못된 출처 ID 5개가 있지만 두 위키 job은 completed: 저장 보호가 동작해도 citationIntegrity는 실패로 유지한다.
- live basic-idempotency 위키 job INTERNAL_ERROR 1건. 원시 위키 내용에서 U+0000 확인; 저장 실패 원인 후보이나 이 실행 로그만으로 확정하지 않는다. 출처 ID 오염 수정으로 모든 저장 실패를 해결했다고 주장하지 않는다. 추가 수정/유료 재실행 없음.
- 의미/사실/출처 지지의 전체 사람 검토 미실시. 알려진 사실 오류 및 모호성은 후속 과제다.

**향후 생성 품질 after는 사용자 다음 지시 후, 동일 v2 코드·frozen 데이터/rubric·모델·조건·모드당 반복 1회로만 직접 비교한다.** 반복을 늘리려면 before도 같은 수로 별도 승인·측정해야 한다. 현재 after는 미수행이다.

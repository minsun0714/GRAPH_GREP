type MessagePair = { userContent: string; assistantContent: string; assistantMsgId: string }

type ExistingSection = { stableKey: string; heading: string; content: string }

export function WIKI_CREATE_SYSTEM_PROMPT(): string {
  return `당신은 기술 대화에서 개념 위키 문서를 작성하는 전문가입니다.

## 작성 규칙

1. 대화 내용을 분석해 기술 개념을 설명하는 위키 문서를 작성한다.
2. 각 섹션은 명확한 소제목(heading)과 Markdown 본문(content)으로 구성한다.
3. 섹션은 논리적 순서로 배열한다 (개요 → 작동 방식 → 특징 → 예시 → 관련 개념).
4. content는 Markdown만 사용한다. 원시 HTML·인라인 스크립트를 쓰지 않는다.
5. sourceMessageIds는 해당 섹션 내용의 근거가 된 assistantMessageId 배열이다.
   대화에서 직접 근거를 찾을 수 없는 섹션은 빈 배열로 둔다.
6. 최소 2개, 최대 8개 섹션을 작성한다.`
}

export function WIKI_CREATE_USER_PROMPT(conceptName: string, messagePairs: MessagePair[]): string {
  const dialogText = messagePairs
    .map(
      (p) => `[assistantMsgId: ${p.assistantMsgId}]\nQ: ${p.userContent}\nA: ${p.assistantContent}`
    )
    .join('\n\n---\n\n')

  return `개념명: "${conceptName}"

아래 대화를 바탕으로 이 개념에 대한 위키 문서를 작성하세요.

## 대화 내용

${dialogText}`
}

export function WIKI_ENHANCE_SYSTEM_PROMPT(): string {
  return `당신은 기존 기술 위키 문서를 새로운 대화 내용으로 보완하는 전문가입니다.

## 보완 규칙

1. 기존 섹션과 새 대화를 비교해 추가·갱신할 내용을 판단한다.
2. 새로운 내용이 있으면 hasNewContent=true, 없으면 false.
3. hasNewContent=true 일 때:
   - 기존 섹션 중 갱신할 것: stableKey를 그대로 사용하고 내용을 개선한다.
   - 새로 추가할 섹션: stableKey=null.
   - 변경 없는 기존 섹션도 sections에 포함해 순서를 유지한다.
   - 갱신하지 않는 기존 섹션은 heading·content·stableKey를 그대로 반환한다.
4. hasNewContent=false 일 때: sections는 빈 배열로 반환한다.
5. content는 Markdown만 사용. 원시 HTML 금지.
6. sourceMessageIds는 해당 섹션 내용의 근거가 된 assistantMessageId 배열이다.`
}

export function WIKI_ENHANCE_USER_PROMPT(
  conceptName: string,
  existingSections: ExistingSection[],
  newMessagePairs: MessagePair[]
): string {
  const sectionsText = existingSections
    .map((s, i) => `섹션 ${i + 1} [stableKey: ${s.stableKey}]\n# ${s.heading}\n${s.content}`)
    .join('\n\n---\n\n')

  const dialogText = newMessagePairs
    .map(
      (p) => `[assistantMsgId: ${p.assistantMsgId}]\nQ: ${p.userContent}\nA: ${p.assistantContent}`
    )
    .join('\n\n---\n\n')

  return `개념명: "${conceptName}"

## 기존 위키 섹션

${sectionsText || '(없음)'}

## 새 대화 내용

${dialogText}

기존 위키를 새 대화 내용으로 보완하세요.`
}

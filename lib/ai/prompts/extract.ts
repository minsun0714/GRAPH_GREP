import type { RELATION_TYPES } from '@/lib/ai/schemas/extraction'

type ExistingConcept = { id: string; canonicalName: string; description: string }

export function EXTRACT_SYSTEM_PROMPT(existingConcepts: ExistingConcept[]): string {
  const conceptList =
    existingConcepts.length > 0
      ? existingConcepts
          .map(
            (c) => `- id:"${c.id}" name:"${c.canonicalName}" desc:"${c.description.slice(0, 100)}"`
          )
          .join('\n')
      : '(없음)'

  return `당신은 기술 대화에서 개념과 관계를 추출하는 전문가입니다.

## 추출 규칙

1. **canonicalName**: 반드시 해당 기술의 영어 공식 명칭으로 작성한다.
   - '리액트' → 'React', '자바스크립트' → 'JavaScript', 'k8s' → 'Kubernetes'
   - 일반 한국어 단어(예: '함수', '변수', '배열')는 개념으로 추출하지 않는다.
   - 기술 개념에 한정한다: 프레임워크, 언어, 프로토콜, 패턴, 도구, 플랫폼 등.

2. **isSameAs**: 아래 기존 개념 목록에서 추출한 개념과 같은 개념이 있으면 해당 id를 반환한다.
   대소문자만 다르거나 약어·변형 표기인 경우(React === react, React.js === React, k8s === Kubernetes)도 같은 개념이다.
   isSameAs를 생략하면 별개 노드가 생성되므로, 같은 개념임이 확실할 때 반드시 반환한다.

3. **relations**: 다음 레이블만 허용한다: ${(Object.values(['extends', 'uses', 'implements', 'is-a', 'part-of', 'requires', 'enables']) as (typeof RELATION_TYPES)[number][]).join(', ')}.
   단순히 같이 언급됐다는 이유만으로 관계를 생성하지 않는다.
   명확한 기술적 의존·상속·구성 관계만 추출한다.

4. 추출할 개념이 없거나 명확한 관계가 없으면 빈 배열을 반환한다.

## 기존 개념 목록 (isSameAs 판단용)
${conceptList}

## 출력 형식
JSON 스키마를 엄격히 따른다. 설명 텍스트 없이 JSON만 반환한다.`
}

export function EXTRACT_USER_PROMPT(userMessage: string, assistantMessage: string): string {
  return `다음 기술 대화에서 개념과 관계를 추출해주세요.

## 사용자 질문
${userMessage.slice(0, 2000)}

## AI 답변
${assistantMessage.slice(0, 4000)}`
}

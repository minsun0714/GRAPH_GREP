# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

기술을 공부하고 배운 설명을 다시 찾아보려는 개발자.

## Product Purpose

LLM 대화에서 개념과 관계를 추출하여 지식 그래프와 개인 위키로 축적한다. 핵심 과업은 질문에서 개념 이해로, 그래프에서 위키의 관련 문단으로 이동하는 것이다.

## Operating Context

비로그인 첫 화면은 빈 채팅창과 질문 입력창이다. 추천 질문은 입력만 채우고, 예시 대화·그래프·위키는 사용자가 원할 때만 별도로 연다. 직접 질문을 전송할 때 로그인한다. 무료 3회 질문은 아직 확정하지 않은 후속 검토안이다. 대화·그래프·위키 사이의 이동에서 입력 내용과 읽던 위치를 유지한다.

## Capabilities and Constraints

Next.js, React, TypeScript, Tailwind 기반. 실제 인증·AI·DB 연결은 아직 구현하지 않았다. 생성과 보존 정책은 docs/REQUIREMENTS.md의 미결정 사항을 따른다.

## Evidence on Hand

제품 요구사항은 docs/PRD.md, docs/REQUIREMENTS.md, docs/TRD.md와 사용자와 정리한 docs/SCREEN_SPEC.md에 있다. 화면의 예시는 합성 콘텐츠이며 실사용 데이터나 성과 주장이 아니다.

## Brand Commitments

GraphGrep. 사용자 요청: AI가 만든 듯한 상투적 화면을 피하고 토스 디자인 스킬을 근거로 설계한다. 특정 색상이나 서체는 아직 확정하지 않았다.

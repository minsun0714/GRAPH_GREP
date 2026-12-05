// 추출 등록 경계 (③ 단계에서는 no-op).
// ④ 그래프 추출 구현 시 이 파일을 채워서 extractionId를 반환한다.

export async function registerExtraction(_params: {
  userMessageId: string
  assistantMessageId: string
  sessionId: string
  userId: string
}): Promise<string | null> {
  // TODO(step-4): Extraction 레코드 생성 후 ID 반환
  return null
}

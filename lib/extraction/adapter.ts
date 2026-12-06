import { prisma } from '@/lib/db'

export async function registerExtraction(params: {
  userMessageId: string
  assistantMessageId: string
  sessionId: string
  userId: string
}): Promise<string | null> {
  const { userMessageId, assistantMessageId, sessionId, userId } = params

  // assistantMessageId @unique → 중복 생성 방지
  let extractionId: string
  try {
    const created = await prisma.extraction.create({
      data: { userMessageId, assistantMessageId, sessionId, userId, status: 'pending' },
    })
    extractionId = created.id
  } catch (err: unknown) {
    // P2002: unique constraint (assistantMessageId 중복) → 기존 레코드 반환
    if (isPrismaUniqueError(err)) {
      const existing = await prisma.extraction
        .findUnique({ where: { assistantMessageId } })
        .catch(() => null)
      return existing?.id ?? null
    }
    console.error('[registerExtraction] error:', err)
    return null
  }

  // 메시지 extractionStatus pending으로 표시
  await prisma.message
    .update({ where: { id: assistantMessageId }, data: { extractionStatus: 'pending' } })
    .catch(() => {})

  return extractionId
}

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: string }).code === 'P2002'
  )
}

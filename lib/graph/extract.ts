import { generateObject } from 'ai'
import { getModel } from '@/lib/ai/provider'
import { prisma } from '@/lib/db'
import { ExtractionSchema } from '@/lib/ai/schemas/extraction'
import { EXTRACT_SYSTEM_PROMPT, EXTRACT_USER_PROMPT } from '@/lib/ai/prompts/extract'
import { normalizeRelationIds } from './normalize'
import { findOrCreateConcept } from './merge'

function getExtractModelVersion(): string {
  return process.env.AI_EXTRACT_MODEL ?? process.env.AI_MODEL ?? 'unknown'
}

const PENDING_TIMEOUT_MS = 15 * 60 * 1000 // 15분
const RUNNING_TIMEOUT_MS = 5 * 60 * 1000 // 5분

export async function recoverStaleExtractions(sessionId: string, userId: string): Promise<void> {
  const now = new Date()
  await prisma.extraction
    .updateMany({
      where: {
        sessionId,
        userId,
        OR: [
          {
            status: 'pending',
            updatedAt: { lt: new Date(now.getTime() - PENDING_TIMEOUT_MS) },
          },
          {
            status: 'running',
            updatedAt: { lt: new Date(now.getTime() - RUNNING_TIMEOUT_MS) },
          },
        ],
      },
      data: { status: 'failed', errorCode: 'STALE' },
    })
    .catch((err) => console.error('[recoverStaleExtractions] error:', err))
}

export async function runExtraction(extractionId: string): Promise<void> {
  // 1. Extraction 레코드 로드 및 원자적 pending → running 전환
  const updated = await prisma.extraction
    .updateMany({
      where: { id: extractionId, status: 'pending' },
      data: { status: 'running' },
    })
    .catch(() => ({ count: 0 }))

  if (updated.count === 0) return // 이미 running/done/failed

  const extraction = await prisma.extraction
    .findUnique({ where: { id: extractionId } })
    .catch(() => null)
  if (!extraction) return

  const { sessionId, userId, userMessageId, assistantMessageId } = extraction

  try {
    // 2. 세션 존재 확인 (삭제된 세션 보호)
    const session = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) {
      await markFailed(extractionId, assistantMessageId, 'SESSION_DELETED')
      return
    }

    // 3. 메시지 로드
    const [userMsg, assistantMsg] = await Promise.all([
      prisma.message.findFirst({ where: { id: userMessageId, sessionId } }),
      prisma.message.findFirst({ where: { id: assistantMessageId, sessionId } }),
    ])
    if (!userMsg || !assistantMsg) {
      await markFailed(extractionId, assistantMessageId, 'SESSION_DELETED')
      return
    }

    // 4. 사용자의 기존 개념 목록 (isSameAs 판단용, 최근 100개로 제한)
    const existingConcepts = await prisma.concept.findMany({
      where: { userId },
      select: { id: true, canonicalName: true, description: true },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    })

    // 5. AI 추출
    const { object: extracted } = await generateObject({
      model: getModel('extract'),
      schema: ExtractionSchema,
      system: EXTRACT_SYSTEM_PROMPT(existingConcepts),
      prompt: EXTRACT_USER_PROMPT(userMsg.content, assistantMsg.content),
    })

    if (extracted.concepts.length === 0 && extracted.relations.length === 0) {
      // 추출 결과 없음 — 정상 완료
      await markDone(extractionId, assistantMessageId, getExtractModelVersion())
      return
    }

    // 6. 개념·관계 저장 (트랜잭션)
    await prisma.$transaction(async (tx) => {
      // 세션이 트랜잭션 중 삭제됐을 가능성 재확인
      const stillExists = await tx.learningSession.findFirst({
        where: { id: sessionId, userId },
        select: { id: true },
      })
      if (!stillExists) return

      // name → conceptId 맵
      const nameToId = new Map<string, string>()

      for (const c of extracted.concepts) {
        try {
          const conceptId = await findOrCreateConcept({
            userId,
            canonicalName: c.canonicalName,
            description: c.description,
            isSameAs: c.isSameAs,
            tx,
          })
          nameToId.set(c.canonicalName.toLowerCase(), conceptId)
          // 원본 명칭이 canonicalName과 다르면 alias 저장
          if (c.name.toLowerCase() !== c.canonicalName.toLowerCase()) {
            await tx.conceptAlias
              .upsert({
                where: { conceptId_alias: { conceptId, alias: c.name } },
                create: { conceptId, alias: c.name, sessionId },
                update: {},
              })
              .catch(() => {}) // 중복 무시
          }
          // SessionConcept 연결
          await tx.sessionConcept
            .upsert({
              where: { sessionId_conceptId: { sessionId, conceptId } },
              create: { sessionId, conceptId },
              update: {},
            })
            .catch(() => {}) // 중복 무시
        } catch (err) {
          console.error('[runExtraction] concept upsert error:', err)
        }
      }

      // 관계 저장 (개념 삭제 경합 시 해당 관계만 skip)
      for (const r of extracted.relations) {
        try {
          const srcId = nameToId.get(r.source.toLowerCase())
          const tgtId = nameToId.get(r.target.toLowerCase())
          if (!srcId || !tgtId || srcId === tgtId) continue

          const { sourceConceptId, targetConceptId } = normalizeRelationIds(
            srcId,
            tgtId,
            r.direction
          )

          await tx.conceptRelation
            .upsert({
              where: {
                userId_sourceConceptId_targetConceptId_label_direction_sessionId: {
                  userId,
                  sourceConceptId,
                  targetConceptId,
                  label: r.label,
                  direction: r.direction,
                  sessionId,
                },
              },
              create: {
                userId,
                sourceConceptId,
                targetConceptId,
                label: r.label,
                direction: r.direction,
                sourceType: r.sourceType,
                sessionId,
                messageId: assistantMessageId,
              },
              update: {},
            })
            .catch(() => {}) // 개념 삭제 경합 시 FK 오류 → skip
        } catch (err) {
          console.error('[runExtraction] relation upsert error:', err)
        }
      }

      // 추출 완료 상태 업데이트
      await tx.extraction.updateMany({
        where: { id: extractionId },
        data: { status: 'done', errorCode: null },
      })
      await tx.message.updateMany({
        where: { id: assistantMessageId },
        data: {
          extractionStatus: 'done',
          extractionModelVersion: getExtractModelVersion(),
        },
      })
    })
  } catch (err) {
    console.error('[runExtraction] error:', err)
    // AI_APICallError / AI_TypeValidationError 등 Vercel AI SDK 에러 클래스명 포함
    const isAiError =
      err instanceof Error &&
      (err.constructor.name.startsWith('AI_') || err.message.includes('AI_'))
    const code = isAiError ? 'AI_EXTRACTION_FAILED' : 'DB_ERROR'
    await markFailed(extractionId, assistantMessageId, code)
  }
}

async function markFailed(
  extractionId: string,
  assistantMessageId: string,
  errorCode: string
): Promise<void> {
  // updateMany: record가 없어도 P2025 없이 조용히 무시
  await prisma
    .$transaction([
      prisma.extraction.updateMany({
        where: { id: extractionId },
        data: { status: 'failed', errorCode },
      }),
      prisma.message.updateMany({
        where: { id: assistantMessageId },
        data: { extractionStatus: 'failed' },
      }),
    ])
    .catch((e) => console.error('[markFailed]', e))
}

async function markDone(
  extractionId: string,
  assistantMessageId: string,
  modelVersion: string
): Promise<void> {
  await prisma
    .$transaction([
      prisma.extraction.updateMany({
        where: { id: extractionId },
        data: { status: 'done', errorCode: null },
      }),
      prisma.message.updateMany({
        where: { id: assistantMessageId },
        data: { extractionStatus: 'done', extractionModelVersion: modelVersion },
      }),
    ])
    .catch((e) => console.error('[markDone]', e))
}

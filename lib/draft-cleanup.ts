import { prisma } from '@/lib/db'

/** Bounded batches keep cleanup transactions short; locked/in-flight rows wait for the next run. */
export async function cleanupExpiredDrafts(db: Pick<typeof prisma, '$executeRaw'> = prisma) {
  let drafts = 0
  let counters = 0
  for (let batch = 0; batch < 10; batch++) {
    const removedDrafts = await db.$executeRaw`
      DELETE FROM "Draft" WHERE "id" IN (
        SELECT "id" FROM "Draft" WHERE "expiresAt" < NOW()
        ORDER BY "expiresAt" LIMIT 1000 FOR UPDATE SKIP LOCKED
      )`
    const removedCounters = await db.$executeRaw`
      DELETE FROM "RequestLimit" WHERE ("key", "windowSeconds", "windowStart") IN (
        SELECT "key", "windowSeconds", "windowStart" FROM "RequestLimit" WHERE "expiresAt" < NOW()
        ORDER BY "expiresAt" LIMIT 1000 FOR UPDATE SKIP LOCKED
      )`
    drafts += removedDrafts
    counters += removedCounters
    if (removedDrafts < 1000 && removedCounters < 1000) break
  }
  return { drafts, counters }
}

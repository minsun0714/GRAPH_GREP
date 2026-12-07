import { expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { cleanupExpiredDrafts } from './draft-cleanup'

it('cleans expired rows in bounded batches and preserves live rows (isolated temporary tables)', async () => {
  await prisma.$transaction(async (tx) => {
    // Temporary tables shadow production names only on this connection, then disappear.
    await tx.$executeRaw`CREATE TEMP TABLE "Draft" ("id" TEXT PRIMARY KEY, "expiresAt" TIMESTAMP) ON COMMIT DROP`
    await tx.$executeRaw`CREATE TEMP TABLE "RequestLimit" ("key" TEXT, "windowSeconds" INTEGER, "windowStart" TIMESTAMP, "expiresAt" TIMESTAMP) ON COMMIT DROP`
    await tx.$executeRaw`INSERT INTO "Draft" SELECT n::text, NOW() - interval '1 day' FROM generate_series(1, 1005) n`
    await tx.$executeRaw`INSERT INTO "Draft" VALUES ('live', NOW() + interval '1 day')`
    await tx.$executeRaw`INSERT INTO "RequestLimit" VALUES ('expired', 60, NOW() - interval '1 day', NOW() - interval '1 hour'), ('live', 60, NOW(), NOW() + interval '1 minute')`
    expect(await cleanupExpiredDrafts(tx)).toEqual({ drafts: 1005, counters: 1 })
    expect(await tx.$queryRaw`SELECT "id" FROM "Draft"`).toEqual([{ id: 'live' }])
    expect(await tx.$queryRaw`SELECT "key" FROM "RequestLimit"`).toEqual([{ key: 'live' }])
    expect(await cleanupExpiredDrafts(tx)).toEqual({ drafts: 0, counters: 0 })
  })
})

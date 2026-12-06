-- 개념당 활성 위키 작업 1개만 허용: pending/running 상태에서 (userId, conceptId) unique.
-- Prisma schema에서 partial index를 직접 표현할 수 없어 raw migration으로 추가.
CREATE UNIQUE INDEX "wiki_job_one_active"
  ON "WikiJob" ("userId", "conceptId")
  WHERE "status" IN ('pending', 'running');

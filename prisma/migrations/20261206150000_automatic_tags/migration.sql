-- AlterTable
ALTER TABLE "Concept" DROP COLUMN "tagsEdited",
DROP COLUMN "tagsRevision",
ADD COLUMN     "tagAttempts" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "tagVersion";

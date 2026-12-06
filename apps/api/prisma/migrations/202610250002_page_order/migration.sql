ALTER TABLE "Entry" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "modelId" ORDER BY "createdAt" DESC, id ASC) - 1 AS position
  FROM "Entry"
)
UPDATE "Entry" SET "sortOrder" = ranked.position FROM ranked WHERE "Entry".id = ranked.id;

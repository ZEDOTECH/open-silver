-- Leave historical snapshots null; current names are resolved only when reading.
ALTER TABLE "Audit" ADD COLUMN "actorName" TEXT, ADD COLUMN "actorType" TEXT;

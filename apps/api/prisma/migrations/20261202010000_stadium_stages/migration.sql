BEGIN;

ALTER TABLE "CapitalProject"
    ADD COLUMN "stageKey" VARCHAR(40),
    ADD COLUMN "addedSeats" INTEGER NOT NULL DEFAULT 0;

DROP INDEX "CapitalProject_one_active_per_facility";

CREATE UNIQUE INDEX "CapitalProject_one_active_per_facility"
    ON "CapitalProject"("saveId", "facilityId")
    WHERE "completedOn" IS NULL AND "stageKey" IS NULL;

CREATE UNIQUE INDEX "CapitalProject_stage_per_level"
    ON "CapitalProject"("saveId", "facilityId", "targetLevel", "stageKey");

COMMIT;

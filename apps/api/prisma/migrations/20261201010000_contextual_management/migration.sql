BEGIN;

ALTER TABLE "Club" ADD COLUMN "budgetBaseCents" BIGINT NOT NULL DEFAULT 0 CHECK ("budgetBaseCents" >= 0);
UPDATE "Club" AS club SET "budgetBaseCents" = COALESCE((
    SELECT SUM(budget."allocatedCents") FROM "Budget" AS budget
    WHERE budget."saveId" = club."saveId" AND budget."clubId" = club.id
), 0);

ALTER TABLE "Budget" ADD COLUMN "percentage" INTEGER CHECK ("percentage" BETWEEN 0 AND 100);
INSERT INTO "Budget" ("id", "saveId", "clubId", "category", "allocatedCents", "percentage")
SELECT gen_random_uuid(), "saveId", id, category, 0, 0
FROM "Club" CROSS JOIN (VALUES ('salaries'), ('reserve')) AS new_categories(category)
WHERE "isManaged"
ON CONFLICT ("saveId", "clubId", "category") DO NOTHING;

CREATE TABLE "ReservePlan" (
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "objective" VARCHAR(80) NOT NULL CHECK (length(trim("objective")) > 0),
    "fixedCents" BIGINT CHECK ("fixedCents" > 0),
    "percentage" INTEGER CHECK ("percentage" BETWEEN 1 AND 100),
    "nextDeposit" DATE,
    CHECK (
        ("nextDeposit" IS NULL AND "fixedCents" IS NULL AND "percentage" IS NULL)
        OR ("nextDeposit" IS NOT NULL AND (("fixedCents" IS NULL) <> ("percentage" IS NULL)))
    ),
    PRIMARY KEY ("saveId", "clubId"),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "ReservePlan" ("saveId", "clubId", "objective")
SELECT "saveId", "clubId", 'Reserva financeira do mandato'
FROM "LedgerEntry" WHERE "account" = 'reserve'
GROUP BY "saveId", "clubId" HAVING SUM("amountCents") > 0;

ALTER TABLE "GameEvent"
    ADD COLUMN "category" VARCHAR(20) NOT NULL DEFAULT 'board'
        CHECK ("category" IN ('board', 'supporters', 'press', 'financial', 'injuries', 'hiring', 'academy', 'sponsors')),
    ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0 CHECK ("priority" BETWEEN 0 AND 2),
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "readAt" TIMESTAMP(3);

UPDATE "GameEvent" SET "category" = CASE
    WHEN "type" LIKE 'supporters.%' OR "type" IN ('stakeholders.matchday', 'presidency.event') THEN 'supporters'
    WHEN "type" LIKE 'finance.%' OR "type" IN ('presidency.reserve', 'presidency.budget') THEN 'financial'
    WHEN "type" = 'presidency.coach' THEN 'hiring'
    WHEN "type" = 'league.result' THEN 'press'
    ELSE 'board'
END, "priority" = CASE
    WHEN "type" IN ('supporters.request', 'league.objective', 'presidency.coach') THEN 1 ELSE 0
END;

CREATE INDEX "GameEvent_saveId_readAt_idx" ON "GameEvent"("saveId", "readAt");
CREATE INDEX "GameEvent_saveId_priority_gameDate_createdAt_idx" ON "GameEvent"("saveId", "priority", "gameDate", "createdAt");

COMMIT;

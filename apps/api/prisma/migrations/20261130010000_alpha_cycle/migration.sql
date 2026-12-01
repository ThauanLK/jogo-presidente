BEGIN;

ALTER TABLE "ScheduledItem" ADD COLUMN "completedAt" DATE;

CREATE TABLE "MatchResult" (
    "saveId" UUID NOT NULL,
    "editionId" UUID NOT NULL,
    "homeClubId" UUID NOT NULL,
    "awayClubId" UUID NOT NULL,
    "gameDate" DATE NOT NULL,
    "homeGoals" INTEGER NOT NULL CHECK ("homeGoals" >= 0),
    "awayGoals" INTEGER NOT NULL CHECK ("awayGoals" >= 0),
    "homeStrength" INTEGER NOT NULL CHECK ("homeStrength" BETWEEN 0 AND 100),
    "awayStrength" INTEGER NOT NULL CHECK ("awayStrength" BETWEEN 0 AND 100),
    "rulesetVersion" INTEGER NOT NULL,
    CHECK ("homeClubId" <> "awayClubId"),
    PRIMARY KEY ("saveId", "editionId", "homeClubId", "awayClubId"),
    FOREIGN KEY ("saveId", "editionId") REFERENCES "CompetitionEdition"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "editionId", "homeClubId") REFERENCES "CompetitionEntry"("saveId", "editionId", "clubId") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "editionId", "awayClubId") REFERENCES "CompetitionEntry"("saveId", "editionId", "clubId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "MatchResult_saveId_gameDate_idx" ON "MatchResult"("saveId", "gameDate");
CREATE INDEX "MatchResult_saveId_editionId_awayClubId_idx" ON "MatchResult"("saveId", "editionId", "awayClubId");

CREATE TABLE "TurnAdvance" (
    "saveId" UUID NOT NULL REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "requestId" UUID NOT NULL,
    "previousDate" DATE NOT NULL,
    "gameDate" DATE NOT NULL CHECK ("gameDate" = "previousDate" + 1),
    "revision" INTEGER NOT NULL,
    "summary" JSONB NOT NULL,
    PRIMARY KEY ("saveId", "requestId"),
    UNIQUE ("saveId", "gameDate")
);

WITH leagues AS (
    SELECT "saveId", "id" FROM "CompetitionEdition"
    WHERE "name" = 'Liga Regional' AND "season" = 2027
), added_clubs AS (
    INSERT INTO "Club" ("id", "saveId", "name", "city")
    SELECT gen_random_uuid(), leagues."saveId", opponents.name, opponents.city
    FROM leagues
    CROSS JOIN (VALUES ('Esportivo Horizonte', 'Bela Vista'), ('Ferroviário do Cedro', 'Vale do Cedro')) AS opponents(name, city)
    WHERE NOT EXISTS (
        SELECT 1 FROM "Club" WHERE "Club"."saveId" = leagues."saveId" AND "Club"."name" = opponents.name
    )
    RETURNING "id", "saveId"
)
INSERT INTO "CompetitionEntry" ("saveId", "editionId", "clubId")
SELECT leagues."saveId", leagues."id", added_clubs."id"
FROM added_clubs JOIN leagues USING ("saveId");

COMMIT;

BEGIN;

ALTER TABLE "Person"
    ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "weeklyWageCents" BIGINT NOT NULL DEFAULT 800000 CHECK ("weeklyWageCents" >= 0);
CREATE UNIQUE INDEX "Person_one_active_coach" ON "Person"("saveId", "clubId")
    WHERE "active" AND "role" IN ('Treinador', 'Treinadora');

ALTER TABLE "LedgerEntry" ADD COLUMN "account" VARCHAR(12) NOT NULL DEFAULT 'cash'
    CHECK ("account" IN ('cash', 'reserve'));

CREATE TABLE "SeasonObjective" (
    "saveId" UUID NOT NULL,
    "editionId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "targetPosition" INTEGER NOT NULL CHECK ("targetPosition" > 0),
    PRIMARY KEY ("saveId", "editionId", "clubId"),
    FOREIGN KEY ("saveId", "editionId", "clubId")
        REFERENCES "CompetitionEntry"("saveId", "editionId", "clubId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "PresidentialDecision" (
    "saveId" UUID NOT NULL REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "requestId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "gameDate" DATE NOT NULL,
    "fingerprint" VARCHAR(255) NOT NULL,
    "summary" JSONB NOT NULL,
    PRIMARY KEY ("saveId", "requestId"),
    UNIQUE ("saveId", "revision")
);

CREATE UNIQUE INDEX "GameEvent_saveId_id_key" ON "GameEvent"("saveId", "id");
CREATE TABLE "EventDecision" (
    "saveId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "answer" VARCHAR(40),
    PRIMARY KEY ("saveId", "eventId"),
    UNIQUE ("saveId", "kind"),
    FOREIGN KEY ("saveId", "eventId") REFERENCES "GameEvent"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

WITH messages AS (
    INSERT INTO "GameEvent" ("id", "saveId", "type", "title", "message", "gameDate")
    SELECT gen_random_uuid(), "saveId", 'supporters.request', 'Encontro com a torcida',
           'A associação de torcedores pediu uma reunião aberta com a presidência.', "currentDate"
    FROM "GameClock"
    RETURNING "saveId", "id"
)
INSERT INTO "EventDecision" ("saveId", "eventId", "kind")
SELECT "saveId", "id", 'supporters-meeting' FROM messages;

COMMIT;

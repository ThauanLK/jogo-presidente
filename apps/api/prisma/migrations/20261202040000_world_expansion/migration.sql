BEGIN;

ALTER TABLE "GameSave" ADD COLUMN "expandedWorld" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "CompetitionEdition" DROP CONSTRAINT "CompetitionEdition_format_check";
ALTER TABLE "CompetitionEdition" ADD CONSTRAINT "CompetitionEdition_format_check" CHECK (
    kind IN ('league', 'second-division', 'third-division')
    OR (kind IN ('national', 'continental', 'atlantic', 'intercontinental') AND "opensOn" IS NOT NULL)
);

CREATE UNIQUE INDEX "PlayerContract_saveId_id_key" ON "PlayerContract"("saveId", id);

CREATE TABLE "PlayerLoan" (
    id UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "contractId" UUID NOT NULL,
    "originId" UUID NOT NULL,
    "destinationId" UUID NOT NULL,
    "startsOn" DATE NOT NULL,
    "returnsOn" DATE NOT NULL,
    "returnedOn" DATE,
    "feeCents" BIGINT NOT NULL CHECK ("feeCents" > 0),
    appearances INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    "ratingTotal" INTEGER NOT NULL DEFAULT 0,
    CHECK ("originId" <> "destinationId"),
    CHECK ("returnsOn" > "startsOn"),
    CHECK ("returnedOn" IS NULL OR "returnedOn" >= "returnsOn"),
    CHECK (wins >= 0 AND draws >= 0 AND wins + draws <= appearances),
    CHECK ("ratingTotal" BETWEEN 0 AND appearances * 100),
    FOREIGN KEY ("saveId", "playerId") REFERENCES "Person"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "contractId") REFERENCES "PlayerContract"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "originId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "destinationId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PlayerLoan_one_active" ON "PlayerLoan"("saveId", "playerId") WHERE "returnedOn" IS NULL;
CREATE INDEX "PlayerLoan_saveId_returnedOn_returnsOn_idx" ON "PlayerLoan"("saveId", "returnedOn", "returnsOn");
CREATE INDEX "PlayerLoan_saveId_playerId_startsOn_idx" ON "PlayerLoan"("saveId", "playerId", "startsOn");
CREATE INDEX "Person_saveId_name_id_idx" ON "Person"("saveId", name, id);

COMMIT;

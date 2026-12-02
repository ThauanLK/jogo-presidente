BEGIN;

ALTER TABLE "Person" ADD COLUMN "position" VARCHAR(24), ADD COLUMN "marketValueCents" BIGINT;
ALTER TABLE "Person" ADD CONSTRAINT "Person_player_value_check" CHECK (
    ("position" IS NULL AND "marketValueCents" IS NULL) OR ("position" IS NOT NULL AND "marketValueCents" > 0 AND "marketValueCents" IS NOT NULL)
);
CREATE UNIQUE INDEX "Person_saveId_id_key" ON "Person"("saveId", id);
UPDATE "Person" SET "position" = 'Meia', "marketValueCents" = 13500000 WHERE role = 'Capitão do elenco';

INSERT INTO "Person" (id, "saveId", "clubId", name, role, skill, "weeklyWageCents", "position", "marketValueCents")
SELECT gen_random_uuid(), c."saveId", c.id, players.name, 'Jogador', players.skill, players.wage, players.position, players.price
FROM "Club" c JOIN (VALUES
    ('Atlético das Serras', 'Davi Leal', 70, 650000, 'Zagueiro', 11000000),
    ('Atlético das Serras', 'Mateus Vale', 66, 500000, 'Goleiro', 8500000),
    ('Esportivo Horizonte', 'Bruno Nascimento', 76, 950000, 'Atacante', 18500000),
    ('Esportivo Horizonte', 'Igor Melo', 65, 500000, 'Lateral', 7800000),
    ('Ferroviário do Cedro', 'Lucas Paiva', 73, 800000, 'Meia', 14600000),
    ('Ferroviário do Cedro', 'Rafael Dias', 68, 600000, 'Zagueiro', 9600000)
) AS players(club, name, skill, wage, position, price) ON players.club = c.name
WHERE NOT c."isManaged";

ALTER TABLE "ScoutingReport" ADD COLUMN "playerId" UUID, ADD COLUMN "readyOn" DATE, ADD COLUMN "observedOn" DATE;
ALTER TABLE "ScoutingReport" ADD CONSTRAINT "ScoutingReport_saveId_playerId_fkey"
    FOREIGN KEY ("saveId", "playerId") REFERENCES "Person"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "ScoutingReport_saveId_clubId_playerId_key" ON "ScoutingReport"("saveId", "clubId", "playerId");

CREATE TABLE "FinancialCommitment" (
    id UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    source VARCHAR(100) NOT NULL,
    description VARCHAR(160) NOT NULL,
    "amountCents" BIGINT NOT NULL CHECK ("amountCents" <> 0),
    "dueDate" DATE NOT NULL,
    "paidAt" DATE,
    UNIQUE ("saveId", "clubId", source),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "FinancialCommitment_saveId_clubId_paidAt_dueDate_idx" ON "FinancialCommitment"("saveId", "clubId", "paidAt", "dueDate");

CREATE TABLE "DelegationPolicy" (
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "maxFeeCents" BIGINT NOT NULL CHECK ("maxFeeCents" > 0),
    PRIMARY KEY ("saveId", "clubId"),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TransferOffer" (
    id UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "counterpartyId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    direction VARCHAR(4) NOT NULL CHECK (direction IN ('buy', 'sell')),
    status VARCHAR(12) NOT NULL CHECK (status IN ('countered', 'agreed', 'completed', 'rejected', 'expired', 'withdrawn')),
    "proposedCents" BIGINT NOT NULL CHECK ("proposedCents" > 0),
    "priceCents" BIGINT NOT NULL CHECK ("priceCents" > 0),
    "createdOn" DATE NOT NULL,
    "expiresOn" DATE NOT NULL,
    "effectiveOn" DATE,
    CHECK ("clubId" <> "counterpartyId"),
    CHECK (status NOT IN ('agreed', 'completed') OR "effectiveOn" IS NOT NULL),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "counterpartyId") REFERENCES "Club"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "playerId") REFERENCES "Person"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "TransferOffer_saveId_clubId_status_effectiveOn_idx" ON "TransferOffer"("saveId", "clubId", status, "effectiveOn");
CREATE UNIQUE INDEX "TransferOffer_one_open_per_player" ON "TransferOffer"("saveId", "playerId") WHERE status IN ('countered', 'agreed');

CREATE UNIQUE INDEX "Facility_saveId_id_key" ON "Facility"("saveId", id);
CREATE TABLE "CapitalProject" (
    id UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "facilityId" UUID NOT NULL,
    "targetLevel" INTEGER NOT NULL CHECK ("targetLevel" > 1),
    "costCents" BIGINT NOT NULL CHECK ("costCents" > 0),
    "startedOn" DATE NOT NULL,
    "dueDate" DATE NOT NULL CHECK ("dueDate" > "startedOn"),
    "completedOn" DATE,
    FOREIGN KEY ("saveId", "facilityId") REFERENCES "Facility"("saveId", id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CapitalProject_saveId_completedOn_dueDate_idx" ON "CapitalProject"("saveId", "completedOn", "dueDate");
CREATE UNIQUE INDEX "CapitalProject_one_active_per_facility" ON "CapitalProject"("saveId", "facilityId") WHERE "completedOn" IS NULL;

COMMIT;

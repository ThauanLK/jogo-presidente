CREATE TABLE "User" (
    "id" UUID PRIMARY KEY,
    "email" VARCHAR(254) NOT NULL UNIQUE,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "GameSave" (
    "id" UUID PRIMARY KEY,
    "ownerId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "name" VARCHAR(80) NOT NULL,
    "seed" UUID NOT NULL,
    "rulesetVersion" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "GameSave_ownerId_createdAt_idx" ON "GameSave"("ownerId", "createdAt");

CREATE TABLE "GameClock" (
    "saveId" UUID PRIMARY KEY REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "currentDate" DATE NOT NULL
);

CREATE TABLE "Club" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "name" VARCHAR(80) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "isManaged" BOOLEAN NOT NULL DEFAULT false,
    UNIQUE ("saveId", "id")
);
CREATE UNIQUE INDEX "Club_one_managed_per_save" ON "Club"("saveId") WHERE "isManaged";

CREATE TABLE "Person" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "role" VARCHAR(40) NOT NULL,
    "skill" INTEGER NOT NULL CHECK ("skill" BETWEEN 0 AND 100),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Person_saveId_clubId_idx" ON "Person"("saveId", "clubId");

CREATE TABLE "Budget" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "allocatedCents" BIGINT NOT NULL CHECK ("allocatedCents" >= 0),
    "committedCents" BIGINT NOT NULL DEFAULT 0 CHECK ("committedCents" >= 0),
    UNIQUE ("saveId", "clubId", "category"),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "LedgerEntry" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "source" VARCHAR(120) NOT NULL,
    "description" VARCHAR(160) NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "gameDate" DATE NOT NULL,
    UNIQUE ("saveId", "clubId", "source"),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "LedgerEntry_saveId_clubId_gameDate_idx" ON "LedgerEntry"("saveId", "clubId", "gameDate");

CREATE TABLE "ScoutingReport" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "playerName" VARCHAR(100) NOT NULL,
    "notes" VARCHAR(240) NOT NULL,
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ScoutingReport_saveId_clubId_idx" ON "ScoutingReport"("saveId", "clubId");

CREATE TABLE "Facility" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1 CHECK ("level" >= 1),
    UNIQUE ("saveId", "clubId", "kind"),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "CompetitionEdition" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "name" VARCHAR(100) NOT NULL,
    "season" INTEGER NOT NULL,
    UNIQUE ("saveId", "id"),
    UNIQUE ("saveId", "season", "name")
);

CREATE TABLE "CompetitionEntry" (
    "saveId" UUID NOT NULL,
    "editionId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    PRIMARY KEY ("saveId", "editionId", "clubId"),
    FOREIGN KEY ("saveId", "editionId") REFERENCES "CompetitionEdition"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CompetitionEntry_saveId_clubId_idx" ON "CompetitionEntry"("saveId", "clubId");

CREATE TABLE "StakeholderStanding" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "group" VARCHAR(40) NOT NULL,
    "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 0 AND 100),
    UNIQUE ("saveId", "clubId", "group"),
    FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "GameEvent" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "type" VARCHAR(60) NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "message" VARCHAR(240) NOT NULL,
    "gameDate" DATE NOT NULL
);
CREATE INDEX "GameEvent_saveId_gameDate_idx" ON "GameEvent"("saveId", "gameDate");

CREATE TABLE "ScheduledItem" (
    "id" UUID PRIMARY KEY,
    "saveId" UUID NOT NULL REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "source" VARCHAR(120) NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "dueDate" DATE NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    UNIQUE ("saveId", "source")
);
CREATE INDEX "ScheduledItem_saveId_dueDate_priority_idx" ON "ScheduledItem"("saveId", "dueDate", "priority");

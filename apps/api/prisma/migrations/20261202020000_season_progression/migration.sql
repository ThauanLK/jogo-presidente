BEGIN;

-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "careerKey" VARCHAR(24),
ADD COLUMN     "international" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "academyJoinedOn" DATE,
ADD COLUMN     "academyPromotedOn" DATE,
ADD COLUMN     "fitness" INTEGER,
ADD COLUMN     "technique" INTEGER;

-- AlterTable
ALTER TABLE "CompetitionEdition" ADD COLUMN     "kind" VARCHAR(20) NOT NULL DEFAULT 'league',
ADD COLUMN     "opensOn" DATE;

-- AlterTable
ALTER TABLE "CompetitionEntry" ADD COLUMN     "seed" INTEGER;

-- AlterTable
ALTER TABLE "MatchResult" ADD COLUMN     "shootoutWinnerId" UUID;

ALTER TABLE "Person" DROP CONSTRAINT "Person_player_value_check";
ALTER TABLE "Person" ADD CONSTRAINT "Person_player_value_check" CHECK (
    CASE WHEN role = 'Atleta da base' THEN
        "position" IS NOT NULL AND "marketValueCents" IS NULL
        AND "academyJoinedOn" IS NOT NULL AND "academyPromotedOn" IS NULL
    ELSE
        ("position" IS NULL AND "marketValueCents" IS NULL)
        OR ("position" IS NOT NULL AND "marketValueCents" IS NOT NULL AND "marketValueCents" > 0)
    END
);

ALTER TABLE "CompetitionEdition" ADD CONSTRAINT "CompetitionEdition_format_check" CHECK (
    kind IN ('league', 'second-division') OR (kind IN ('national', 'continental') AND "opensOn" IS NOT NULL)
);
ALTER TABLE "MatchResult" ADD CONSTRAINT "MatchResult_shootout_check" CHECK (
    "shootoutWinnerId" IS NULL
    OR ("homeGoals" = "awayGoals" AND "shootoutWinnerId" IN ("homeClubId", "awayClubId"))
);

-- CreateTable
CREATE TABLE "Season" (
    "saveId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "startsOn" DATE NOT NULL,
    "closedOn" DATE,

    CONSTRAINT "Season_pkey" PRIMARY KEY ("saveId","year")
);

-- CreateTable
CREATE TABLE "PlayerContract" (
    "id" UUID NOT NULL,
    "saveId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "closedOn" DATE,
    "endReason" VARCHAR(16),
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "weeklyWageCents" BIGINT NOT NULL,

    CONSTRAINT "PlayerContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademySeasonStat" (
    "saveId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "season" INTEGER NOT NULL,
    "appearances" INTEGER NOT NULL DEFAULT 0,
    "goals" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "initialSkill" INTEGER NOT NULL,
    "finalSkill" INTEGER NOT NULL,
    "technique" INTEGER NOT NULL,
    "fitness" INTEGER NOT NULL,

    CONSTRAINT "AcademySeasonStat_pkey" PRIMARY KEY ("saveId","playerId","season")
);

-- CreateTable
CREATE TABLE "SponsorshipAgreement" (
    "id" UUID NOT NULL,
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "sponsorKey" VARCHAR(24) NOT NULL,
    "sponsorName" VARCHAR(80) NOT NULL,
    "season" INTEGER NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "monthlyCents" BIGINT NOT NULL,
    "startsOn" DATE,
    "endsOn" DATE,
    "closedOn" DATE,

    CONSTRAINT "SponsorshipAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupporterProgram" (
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "plan" VARCHAR(16) NOT NULL,
    "members" INTEGER NOT NULL,

    CONSTRAINT "SupporterProgram_pkey" PRIMARY KEY ("saveId","clubId")
);

-- CreateTable
CREATE TABLE "SupporterProgramMonth" (
    "saveId" UUID NOT NULL,
    "clubId" UUID NOT NULL,
    "month" DATE NOT NULL,
    "plan" VARCHAR(16) NOT NULL,
    "members" INTEGER NOT NULL,
    "revenueCents" BIGINT NOT NULL,
    "expenseCents" BIGINT NOT NULL,

    CONSTRAINT "SupporterProgramMonth_pkey" PRIMARY KEY ("saveId","clubId","month")
);

-- CreateIndex
CREATE INDEX "PlayerContract_saveId_clubId_endsOn_idx" ON "PlayerContract"("saveId", "clubId", "endsOn");

-- CreateIndex
CREATE INDEX "PlayerContract_saveId_playerId_startsOn_idx" ON "PlayerContract"("saveId", "playerId", "startsOn");

-- CreateIndex
CREATE INDEX "SponsorshipAgreement_saveId_clubId_season_idx" ON "SponsorshipAgreement"("saveId", "clubId", "season");

-- CreateIndex
CREATE UNIQUE INDEX "Club_saveId_careerKey_key" ON "Club"("saveId", "careerKey");

-- AddForeignKey
ALTER TABLE "Season" ADD CONSTRAINT "Season_saveId_fkey" FOREIGN KEY ("saveId") REFERENCES "GameSave"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerContract" ADD CONSTRAINT "PlayerContract_saveId_playerId_fkey" FOREIGN KEY ("saveId", "playerId") REFERENCES "Person"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerContract" ADD CONSTRAINT "PlayerContract_saveId_clubId_fkey" FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademySeasonStat" ADD CONSTRAINT "AcademySeasonStat_saveId_playerId_fkey" FOREIGN KEY ("saveId", "playerId") REFERENCES "Person"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SponsorshipAgreement" ADD CONSTRAINT "SponsorshipAgreement_saveId_clubId_fkey" FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterProgram" ADD CONSTRAINT "SupporterProgram_saveId_clubId_fkey" FOREIGN KEY ("saveId", "clubId") REFERENCES "Club"("saveId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupporterProgramMonth" ADD CONSTRAINT "SupporterProgramMonth_saveId_clubId_fkey" FOREIGN KEY ("saveId", "clubId") REFERENCES "SupporterProgram"("saveId", "clubId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "PlayerContract_one_open"
    ON "PlayerContract"("saveId", "playerId") WHERE "closedOn" IS NULL;

CREATE UNIQUE INDEX "SponsorshipAgreement_one_active"
    ON "SponsorshipAgreement"("saveId", "clubId") WHERE "status" = 'active';

CREATE UNIQUE INDEX "SponsorshipAgreement_one_negotiation"
    ON "SponsorshipAgreement"("saveId", "clubId", "season", "sponsorKey") WHERE "status" = 'negotiated';

INSERT INTO "PlayerContract"
    ("id", "saveId", "playerId", "clubId", "startsOn", "endsOn", "weeklyWageCents", "autoRenew")
SELECT gen_random_uuid(), p."saveId", p."id", p."clubId",
    COALESCE(
        (SELECT MAX(t."effectiveOn") FROM "TransferOffer" t WHERE t."saveId" = p."saveId" AND t."playerId" = p."id" AND t."status" = 'completed'),
        (SELECT MIN(e."gameDate") FROM "LedgerEntry" e WHERE e."saveId" = p."saveId" AND e."source" = 'opening-balance'),
        c."currentDate"
    ),
    make_date(EXTRACT(YEAR FROM c."currentDate")::integer, 12, 31),
    p."weeklyWageCents", true
FROM "Person" p JOIN "GameClock" c ON c."saveId" = p."saveId"
WHERE p."active" AND p."position" IS NOT NULL;

COMMIT;

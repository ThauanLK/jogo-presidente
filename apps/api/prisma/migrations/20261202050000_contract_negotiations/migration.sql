ALTER TABLE "PlayerContract" ADD COLUMN "renewalOfferedOn" DATE, ADD COLUMN "signingBonusCents" BIGINT NOT NULL DEFAULT 0 CHECK ("signingBonusCents" >= 0);

BEGIN;

ALTER TABLE "LedgerEntry" DROP CONSTRAINT "LedgerEntry_account_check";
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_account_check"
    CHECK ("account" IN ('cash', 'reserve', 'debt'));

COMMIT;

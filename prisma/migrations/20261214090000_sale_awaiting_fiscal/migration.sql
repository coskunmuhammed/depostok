-- On its own: PostgreSQL does not let a new enum value be used in the transaction that adds it.
ALTER TYPE "SaleStatus" ADD VALUE 'AWAITING_FISCAL' AFTER 'HELD';

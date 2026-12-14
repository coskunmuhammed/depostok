-- On its own: PostgreSQL does not let the transaction that adds an enum value use it, and the next
-- migration's partial index does.
ALTER TYPE "InvoiceStatus" ADD VALUE 'CANCELLED';

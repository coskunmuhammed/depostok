-- Approving or rejecting an invoice difference: who recorded the invoice, who decided, when and why.
ALTER TABLE "InvoiceRecord"
    ADD COLUMN "createdById" TEXT,
    ADD COLUMN "decidedById" TEXT,
    ADD COLUMN "decidedAt" TIMESTAMP(3),
    ADD COLUMN "decisionReason" TEXT;

ALTER TABLE "InvoiceRecord" ADD CONSTRAINT "InvoiceRecord_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceRecord" ADD CONSTRAINT "InvoiceRecord_decidedById_fkey"
    FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- An approved or rejected invoice is final. Without this, moving it off that status would also lift the
-- protection of its match result below.
CREATE OR REPLACE FUNCTION prevent_decided_invoice_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text IN ('APPROVED', 'REJECTED')) THEN
            RAISE EXCEPTION 'Onaylanmış veya reddedilmiş fatura silinemez veya güncellenemez.';
        END IF;
        IF (TG_OP = 'DELETE') THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_protect_decided_invoice_mutation
    BEFORE UPDATE OR DELETE ON "InvoiceRecord"
    FOR EACH ROW EXECUTE FUNCTION prevent_decided_invoice_mutation();

-- A decided invoice's match result keeps the difference it was decided on, so its own status does not say it is
-- final; the invoice's does. MATCHED is still read from the snapshot alone, for the reason given in
-- 20261214090000_matched_snapshot_own_status. Matching never writes APPROVED or REJECTED, so reading the invoice
-- for those two cannot refuse a result being written.
CREATE OR REPLACE FUNCTION prevent_matched_invoice_snapshot_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'MATCHED') THEN
            RAISE EXCEPTION 'MATCHED durumundaki Fatura Eşleştirme Snapshot kaydı silinemez veya güncellenemez.';
        END IF;
        IF EXISTS (SELECT 1 FROM "InvoiceRecord" WHERE id = OLD."invoiceId" AND status::text IN ('APPROVED', 'REJECTED')) THEN
            RAISE EXCEPTION 'Onaylanmış veya reddedilmiş faturanın eşleştirme kaydı silinemez veya güncellenemez.';
        END IF;
        -- A BEFORE DELETE trigger that returns NEW (NULL there) cancels the delete without an error.
        IF (TG_OP = 'DELETE') THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

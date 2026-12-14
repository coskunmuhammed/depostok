-- Correcting or cancelling a wrongly entered invoice, and recording the invoice that takes its place.
ALTER TABLE "InvoiceRecord" ADD COLUMN "replacesInvoiceId" TEXT;
ALTER TABLE "InvoiceRecord" ADD CONSTRAINT "InvoiceRecord_replacesInvoiceId_fkey"
    FOREIGN KEY ("replacesInvoiceId") REFERENCES "InvoiceRecord"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
CREATE INDEX "InvoiceRecord_replacesInvoiceId_idx" ON "InvoiceRecord"("replacesInvoiceId");

-- A cancelled invoice gives its number back. Prisma's schema cannot say "unique except these rows", so this
-- index exists only here.
DROP INDEX "InvoiceRecord_tenantId_supplierId_supplierInvoiceNumber_key";
CREATE UNIQUE INDEX "InvoiceRecord_live_number_key"
    ON "InvoiceRecord"("tenantId", "supplierId", "supplierInvoiceNumber")
    WHERE "status" <> 'CANCELLED';

-- A cancelled invoice is as final as an approved or rejected one, and so is its match result.
CREATE OR REPLACE FUNCTION prevent_decided_invoice_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text IN ('APPROVED', 'REJECTED')) THEN
            RAISE EXCEPTION 'Onaylanmış veya reddedilmiş fatura silinemez veya güncellenemez.';
        END IF;
        IF (OLD.status::text = 'CANCELLED') THEN
            RAISE EXCEPTION 'İptal edilmiş fatura silinemez veya güncellenemez.';
        END IF;
        IF (TG_OP = 'DELETE') THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION prevent_matched_invoice_snapshot_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'MATCHED') THEN
            RAISE EXCEPTION 'MATCHED durumundaki Fatura Eşleştirme Snapshot kaydı silinemez veya güncellenemez.';
        END IF;
        IF EXISTS (SELECT 1 FROM "InvoiceRecord" WHERE id = OLD."invoiceId" AND status::text IN ('APPROVED', 'REJECTED')) THEN
            RAISE EXCEPTION 'Onaylanmış veya reddedilmiş faturanın eşleştirme kaydı silinemez veya güncellenemez.';
        END IF;
        IF EXISTS (SELECT 1 FROM "InvoiceRecord" WHERE id = OLD."invoiceId" AND status::text = 'CANCELLED') THEN
            RAISE EXCEPTION 'İptal edilmiş faturanın eşleştirme kaydı silinemez veya güncellenemez.';
        END IF;
        -- A BEFORE DELETE trigger that returns NEW (NULL there) cancels the delete without an error.
        IF (TG_OP = 'DELETE') THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

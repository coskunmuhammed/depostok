-- A match snapshot is protected by its own status, not by its invoice's: matching writes the invoice's new
-- status before the snapshot in the same transaction, so the invoice row already shows the outcome being
-- written. Reading the invoice instead lets a MATCHED snapshot be overwritten once its invoice is moved off
-- MATCHED, and refuses to rewrite a mismatch snapshot whose invoice has just become MATCHED.
CREATE OR REPLACE FUNCTION prevent_matched_invoice_snapshot_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'MATCHED') THEN
            RAISE EXCEPTION 'MATCHED durumundaki Fatura Eşleştirme Snapshot kaydı silinemez veya güncellenemez.';
        END IF;
        -- A BEFORE DELETE trigger that returns NEW (NULL there) cancels the delete without an error.
        IF (TG_OP = 'DELETE') THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

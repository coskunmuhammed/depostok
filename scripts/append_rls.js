const fs = require('fs');
const path = require('path');

const migPath = path.join(__dirname, '..', 'prisma', 'migrations', '20260726120000_init_phase41_and_phase5', 'migration.sql');

const rlsTables = [
  'Company', 'Branch', 'Warehouse', 'Location', 'User', 'Role', 'Product', 'ProductVariant',
  'StockBalance', 'StockMovement', 'StockMovementItem', 'PurchaseOrder', 'PurchaseOrderItem',
  'GoodsReceipt', 'GoodsReceiptItem', 'SupplierReturn', 'SupplierReturnItem', 'InvoiceRecord',
  'InvoiceItem', 'MatchResultSnapshot', 'DocumentSequence', 'CountSession', 'CountItem',
  'Sale', 'SaleItem', 'SalesReturn', 'SalesReturnItem', 'Payment', 'SyncOperation', 'Device',
  'LabelTemplate', 'SystemSetting', 'Barcode', 'BarcodeSequence', 'PrintJob', 'PrintJobItem',
  'OperationDraft', 'OperationDraftItem', 'DraftScanEvent', 'AuditLog', 'Supplier', 'Category', 'Brand'
];

function appendRlsAndTriggers() {
  let sqlExtra = `\n\n-- ==========================================
-- 1. IMMUTABILITY & INTEGRITY TRIGGERS
-- ==========================================

-- StockMovement Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_completed_movement_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status::text = 'COMPLETED') THEN
        RAISE EXCEPTION 'COMPLETED durumundaki Stok Hareketi veritabanı seviyesinde korumalıdır. Güncellenemez veya silinemez. Düzeltme için Reversal hareketi oluşturunuz.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_stock_movement_update ON "StockMovement";
CREATE TRIGGER trg_protect_stock_movement_update
BEFORE UPDATE OR DELETE ON "StockMovement"
FOR EACH ROW EXECUTE FUNCTION prevent_completed_movement_mutation();

-- StockMovementItem Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_completed_movement_item_mutation()
RETURNS TRIGGER AS $$
DECLARE
    parent_status text;
BEGIN
    SELECT status::text INTO parent_status FROM "StockMovement" WHERE id = OLD."movementId";
    IF (parent_status = 'COMPLETED') THEN
        RAISE EXCEPTION 'COMPLETED stok hareketine bağlı olan kalemler değiştirilemez veya silinemez.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_stock_movement_item_mutation ON "StockMovementItem";
CREATE TRIGGER trg_protect_stock_movement_item_mutation
BEFORE UPDATE OR DELETE ON "StockMovementItem"
FOR EACH ROW EXECUTE FUNCTION prevent_completed_movement_item_mutation();

-- GoodsReceipt Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_completed_goods_receipt_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status::text = 'COMPLETED') THEN
        RAISE EXCEPTION 'COMPLETED durumundaki Mal Kabul İrsaliyesi değiştirilemez veya silinemez. Düzeltme için Tedarikçi İadesi oluşturunuz.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_completed_goods_receipt_mutation ON "GoodsReceipt";
CREATE TRIGGER trg_protect_completed_goods_receipt_mutation
BEFORE UPDATE OR DELETE ON "GoodsReceipt"
FOR EACH ROW EXECUTE FUNCTION prevent_completed_goods_receipt_mutation();

-- GoodsReceiptItem Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_completed_goods_receipt_item_mutation()
RETURNS TRIGGER AS $$
DECLARE
    parent_status text;
BEGIN
    SELECT status::text INTO parent_status FROM "GoodsReceipt" WHERE id = OLD."receiptId";
    IF (parent_status = 'COMPLETED') THEN
        RAISE EXCEPTION 'COMPLETED durumundaki irsaliye kalemleri değiştirilemez veya silinemez.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_completed_goods_receipt_item_mutation ON "GoodsReceiptItem";
CREATE TRIGGER trg_protect_completed_goods_receipt_item_mutation
BEFORE UPDATE OR DELETE ON "GoodsReceiptItem"
FOR EACH ROW EXECUTE FUNCTION prevent_completed_goods_receipt_item_mutation();

-- SupplierReturn Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_completed_supplier_return_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status::text = 'COMPLETED') THEN
        RAISE EXCEPTION 'COMPLETED durumundaki Tedarikçi İadesi değiştirilemez veya silinemez.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_completed_supplier_return_mutation ON "SupplierReturn";
CREATE TRIGGER trg_protect_completed_supplier_return_mutation
BEFORE UPDATE OR DELETE ON "SupplierReturn"
FOR EACH ROW EXECUTE FUNCTION prevent_completed_supplier_return_mutation();

-- MatchResultSnapshot Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_matched_invoice_snapshot_mutation()
RETURNS TRIGGER AS $$
DECLARE
    inv_status text;
BEGIN
    SELECT status::text INTO inv_status FROM "InvoiceRecord" WHERE id = OLD."invoiceId";
    IF (inv_status = 'MATCHED') THEN
        RAISE EXCEPTION 'MATCHED durumundaki Fatura Eşleştirme Snapshot kaydı silinemez veya güncellenemez.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_matched_invoice_snapshot_mutation ON "MatchResultSnapshot";
CREATE TRIGGER trg_protect_matched_invoice_snapshot_mutation
BEFORE UPDATE OR DELETE ON "MatchResultSnapshot"
FOR EACH ROW EXECUTE FUNCTION prevent_matched_invoice_snapshot_mutation();

-- PurchaseOrder Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_closed_purchase_order_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.status::text = 'CLOSED' OR OLD.status::text = 'FULLY_RECEIVED') THEN
        RAISE EXCEPTION 'Kapatılmış veya tam teslim alınmış Satın Alma Siparişi değiştirilemez veya silinemez.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_closed_purchase_order_mutation ON "PurchaseOrder";
CREATE TRIGGER trg_protect_closed_purchase_order_mutation
BEFORE UPDATE OR DELETE ON "PurchaseOrder"
FOR EACH ROW EXECUTE FUNCTION prevent_closed_purchase_order_mutation();

-- AuditLog Immutability Trigger
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'AuditLog verileri değiştirilemez veya silinemez.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_audit_log_mutation ON "AuditLog";
CREATE TRIGGER trg_protect_audit_log_mutation
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- ==========================================
-- 2. RLS SECURITY & LEAST PRIVILEGE GRANTS
-- ==========================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'didim_app_user') THEN
        CREATE ROLE didim_app_user WITH NOLOGIN;
    END IF;
END $$;

GRANT USAGE ON SCHEMA public TO didim_app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO didim_app_user;
REVOKE UPDATE, DELETE ON "AuditLog" FROM didim_app_user;
REVOKE ALL ON TABLE "_prisma_migrations" FROM didim_app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO didim_app_user;
`;

  for (const t of rlsTables) {
    sqlExtra += `
ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "${t}" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_${t}" ON "${t}";
CREATE POLICY "tenant_isolation_policy_${t}" ON "${t}"
FOR ALL
TO didim_app_user
USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));
`;
  }

  fs.appendFileSync(migPath, sqlExtra, 'utf-8');
  console.log('Appended immutability triggers, least privilege grants, and RLS policies to migration.sql successfully!');
}

if (require.main === module) {
  appendRlsAndTriggers();
}

module.exports = { appendRlsAndTriggers };

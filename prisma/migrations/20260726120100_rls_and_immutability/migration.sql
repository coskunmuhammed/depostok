-- Row-level security, tenant isolation policies and immutability triggers.
-- Runs after the baseline schema. The runtime role is granted here without a password;
-- scripts/provision_runtime_user.js adds LOGIN and the password from the environment.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'didim_app_user') THEN
    CREATE ROLE "didim_app_user" WITH NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO "didim_app_user";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "didim_app_user";
REVOKE UPDATE, DELETE ON "AuditLog" FROM "didim_app_user";
REVOKE ALL ON TABLE "_prisma_migrations" FROM "didim_app_user";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "didim_app_user";

-- Immutability triggers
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

CREATE OR REPLACE FUNCTION prevent_completed_sale_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (TG_OP = 'DELETE' AND OLD.status::text IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')) THEN
            RAISE EXCEPTION 'Tamamlanmış satış kayıtları veritabanı seviyesinde korumalıdır ve silinemez.';
        END IF;
        IF (TG_OP = 'UPDATE' AND OLD.status::text IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')) THEN
            IF (NEW.status::text NOT IN ('PARTIALLY_RETURNED', 'RETURNED')) THEN
                RAISE EXCEPTION 'COMPLETED durumundaki Satış kaydı veritabanı seviyesinde korumalıdır ve değiştirilemez. Düzeltme için Satış İade modülünü kullanınız.';
            END IF;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_completed_sale_mutation ON "Sale";

CREATE TRIGGER trg_protect_completed_sale_mutation
    BEFORE UPDATE OR DELETE ON "Sale"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_sale_mutation();

CREATE OR REPLACE FUNCTION prevent_completed_sale_item_mutation()
    RETURNS TRIGGER AS $$
    DECLARE
        target_sale_id text;
        parent_status text;
    BEGIN
        IF (TG_OP = 'INSERT') THEN
            target_sale_id := NEW."saleId";
        ELSE
            target_sale_id := OLD."saleId";
        END IF;

        SELECT status::text INTO parent_status FROM "Sale" WHERE id = target_sale_id;

        IF (parent_status IN ('COMPLETED', 'PARTIALLY_RETURNED', 'RETURNED')) THEN
            IF (TG_OP = 'INSERT') THEN
                RAISE EXCEPTION 'Tamamlanmış bir satışa sonradan yeni kalem eklenemez.';
            ELSIF (TG_OP = 'UPDATE') THEN
                RAISE EXCEPTION 'Tamamlanmış satış kalemleri veritabanı seviyesinde korumalıdır ve değiştirilemez.';
            ELSIF (TG_OP = 'DELETE') THEN
                RAISE EXCEPTION 'Tamamlanmış satış kalemleri veritabanı seviyesinde korumalıdır ve silinemez.';
            END IF;
        END IF;

        IF (TG_OP = 'DELETE') THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_completed_sale_item_mutation ON "SaleItem";

CREATE TRIGGER trg_protect_completed_sale_item_mutation
    BEFORE INSERT OR UPDATE OR DELETE ON "SaleItem"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_sale_item_mutation();

-- AuditLog is append-only for every role, including the owner.
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'AuditLog verileri değiştirilemez veya silinemez.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_audit_log_mutation ON "AuditLog";
CREATE TRIGGER trg_protect_audit_log_mutation
    BEFORE UPDATE OR DELETE ON "AuditLog"
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- Tenant isolation: FORCE RLS plus one policy per tenant table for the runtime role.
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Company" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Company" ON "Company";
CREATE POLICY "tenant_isolation_policy_Company" ON "Company"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Branch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Branch" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Branch" ON "Branch";
CREATE POLICY "tenant_isolation_policy_Branch" ON "Branch"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Warehouse" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Warehouse" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Warehouse" ON "Warehouse";
CREATE POLICY "tenant_isolation_policy_Warehouse" ON "Warehouse"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Location" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Location" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Location" ON "Location";
CREATE POLICY "tenant_isolation_policy_Location" ON "Location"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_User" ON "User";
CREATE POLICY "tenant_isolation_policy_User" ON "User"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Role" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Role" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Role" ON "Role";
CREATE POLICY "tenant_isolation_policy_Role" ON "Role"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Product" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Product" ON "Product";
CREATE POLICY "tenant_isolation_policy_Product" ON "Product"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "ProductVariant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductVariant" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_ProductVariant" ON "ProductVariant";
CREATE POLICY "tenant_isolation_policy_ProductVariant" ON "ProductVariant"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "StockBalance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockBalance" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_StockBalance" ON "StockBalance";
CREATE POLICY "tenant_isolation_policy_StockBalance" ON "StockBalance"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "StockMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockMovement" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_StockMovement" ON "StockMovement";
CREATE POLICY "tenant_isolation_policy_StockMovement" ON "StockMovement"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "StockMovementItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockMovementItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_StockMovementItem" ON "StockMovementItem";
CREATE POLICY "tenant_isolation_policy_StockMovementItem" ON "StockMovementItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PurchaseOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurchaseOrder" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PurchaseOrder" ON "PurchaseOrder";
CREATE POLICY "tenant_isolation_policy_PurchaseOrder" ON "PurchaseOrder"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PurchaseOrderItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurchaseOrderItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PurchaseOrderItem" ON "PurchaseOrderItem";
CREATE POLICY "tenant_isolation_policy_PurchaseOrderItem" ON "PurchaseOrderItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "GoodsReceipt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GoodsReceipt" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_GoodsReceipt" ON "GoodsReceipt";
CREATE POLICY "tenant_isolation_policy_GoodsReceipt" ON "GoodsReceipt"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "GoodsReceiptItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GoodsReceiptItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_GoodsReceiptItem" ON "GoodsReceiptItem";
CREATE POLICY "tenant_isolation_policy_GoodsReceiptItem" ON "GoodsReceiptItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SupplierReturn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SupplierReturn" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SupplierReturn" ON "SupplierReturn";
CREATE POLICY "tenant_isolation_policy_SupplierReturn" ON "SupplierReturn"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SupplierReturnItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SupplierReturnItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SupplierReturnItem" ON "SupplierReturnItem";
CREATE POLICY "tenant_isolation_policy_SupplierReturnItem" ON "SupplierReturnItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "InvoiceRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceRecord" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_InvoiceRecord" ON "InvoiceRecord";
CREATE POLICY "tenant_isolation_policy_InvoiceRecord" ON "InvoiceRecord"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "InvoiceItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_InvoiceItem" ON "InvoiceItem";
CREATE POLICY "tenant_isolation_policy_InvoiceItem" ON "InvoiceItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "MatchResultSnapshot" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MatchResultSnapshot" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_MatchResultSnapshot" ON "MatchResultSnapshot";
CREATE POLICY "tenant_isolation_policy_MatchResultSnapshot" ON "MatchResultSnapshot"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "DocumentSequence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DocumentSequence" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_DocumentSequence" ON "DocumentSequence";
CREATE POLICY "tenant_isolation_policy_DocumentSequence" ON "DocumentSequence"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "CountSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CountSession" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_CountSession" ON "CountSession";
CREATE POLICY "tenant_isolation_policy_CountSession" ON "CountSession"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "CountItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CountItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_CountItem" ON "CountItem";
CREATE POLICY "tenant_isolation_policy_CountItem" ON "CountItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "CashRegister" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CashRegister" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_CashRegister" ON "CashRegister";
CREATE POLICY "tenant_isolation_policy_CashRegister" ON "CashRegister"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "RegisterSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RegisterSession" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_RegisterSession" ON "RegisterSession";
CREATE POLICY "tenant_isolation_policy_RegisterSession" ON "RegisterSession"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Sale" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Sale" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Sale" ON "Sale";
CREATE POLICY "tenant_isolation_policy_Sale" ON "Sale"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SaleItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaleItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SaleItem" ON "SaleItem";
CREATE POLICY "tenant_isolation_policy_SaleItem" ON "SaleItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SalesReturn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SalesReturn" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SalesReturn" ON "SalesReturn";
CREATE POLICY "tenant_isolation_policy_SalesReturn" ON "SalesReturn"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SalesReturnItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SalesReturnItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SalesReturnItem" ON "SalesReturnItem";
CREATE POLICY "tenant_isolation_policy_SalesReturnItem" ON "SalesReturnItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Payment" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Payment" ON "Payment";
CREATE POLICY "tenant_isolation_policy_Payment" ON "Payment"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "ReceiptPrintLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReceiptPrintLog" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_ReceiptPrintLog" ON "ReceiptPrintLog";
CREATE POLICY "tenant_isolation_policy_ReceiptPrintLog" ON "ReceiptPrintLog"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SyncOperation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SyncOperation" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SyncOperation" ON "SyncOperation";
CREATE POLICY "tenant_isolation_policy_SyncOperation" ON "SyncOperation"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Device" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Device" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Device" ON "Device";
CREATE POLICY "tenant_isolation_policy_Device" ON "Device"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "LabelTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabelTemplate" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_LabelTemplate" ON "LabelTemplate";
CREATE POLICY "tenant_isolation_policy_LabelTemplate" ON "LabelTemplate"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SystemSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SystemSetting" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SystemSetting" ON "SystemSetting";
CREATE POLICY "tenant_isolation_policy_SystemSetting" ON "SystemSetting"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Barcode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Barcode" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Barcode" ON "Barcode";
CREATE POLICY "tenant_isolation_policy_Barcode" ON "Barcode"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "BarcodeSequence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BarcodeSequence" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_BarcodeSequence" ON "BarcodeSequence";
CREATE POLICY "tenant_isolation_policy_BarcodeSequence" ON "BarcodeSequence"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PrintJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrintJob" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PrintJob" ON "PrintJob";
CREATE POLICY "tenant_isolation_policy_PrintJob" ON "PrintJob"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PrintJobItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrintJobItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PrintJobItem" ON "PrintJobItem";
CREATE POLICY "tenant_isolation_policy_PrintJobItem" ON "PrintJobItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "OperationDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OperationDraft" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_OperationDraft" ON "OperationDraft";
CREATE POLICY "tenant_isolation_policy_OperationDraft" ON "OperationDraft"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "OperationDraftItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OperationDraftItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_OperationDraftItem" ON "OperationDraftItem";
CREATE POLICY "tenant_isolation_policy_OperationDraftItem" ON "OperationDraftItem"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "DraftScanEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DraftScanEvent" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_DraftScanEvent" ON "DraftScanEvent";
CREATE POLICY "tenant_isolation_policy_DraftScanEvent" ON "DraftScanEvent"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_AuditLog" ON "AuditLog";
CREATE POLICY "tenant_isolation_policy_AuditLog" ON "AuditLog"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Supplier" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Supplier" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Supplier" ON "Supplier";
CREATE POLICY "tenant_isolation_policy_Supplier" ON "Supplier"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Category" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Category" ON "Category";
CREATE POLICY "tenant_isolation_policy_Category" ON "Category"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Brand" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Brand" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Brand" ON "Brand";
CREATE POLICY "tenant_isolation_policy_Brand" ON "Brand"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Notification" ON "Notification";
CREATE POLICY "tenant_isolation_policy_Notification" ON "Notification"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "NotificationPreference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NotificationPreference" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_NotificationPreference" ON "NotificationPreference";
CREATE POLICY "tenant_isolation_policy_NotificationPreference" ON "NotificationPreference"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "SavedFilter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SavedFilter" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_SavedFilter" ON "SavedFilter";
CREATE POLICY "tenant_isolation_policy_SavedFilter" ON "SavedFilter"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "ReportJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReportJob" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_ReportJob" ON "ReportJob";
CREATE POLICY "tenant_isolation_policy_ReportJob" ON "ReportJob"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Customer" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Customer" ON "Customer";
CREATE POLICY "tenant_isolation_policy_Customer" ON "Customer"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "CashMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CashMovement" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_CashMovement" ON "CashMovement";
CREATE POLICY "tenant_isolation_policy_CashMovement" ON "CashMovement"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "Campaign" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Campaign" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_Campaign" ON "Campaign";
CREATE POLICY "tenant_isolation_policy_Campaign" ON "Campaign"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "ManagerApproval" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ManagerApproval" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_ManagerApproval" ON "ManagerApproval";
CREATE POLICY "tenant_isolation_policy_ManagerApproval" ON "ManagerApproval"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "CustomerGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerGroup" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_CustomerGroup" ON "CustomerGroup";
CREATE POLICY "tenant_isolation_policy_CustomerGroup" ON "CustomerGroup"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PriceList" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PriceList" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PriceList" ON "PriceList";
CREATE POLICY "tenant_isolation_policy_PriceList" ON "PriceList"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PriceHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PriceHistory" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PriceHistory" ON "PriceHistory";
CREATE POLICY "tenant_isolation_policy_PriceHistory" ON "PriceHistory"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PriceChangeRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PriceChangeRequest" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PriceChangeRequest" ON "PriceChangeRequest";
CREATE POLICY "tenant_isolation_policy_PriceChangeRequest" ON "PriceChangeRequest"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "LoyaltyAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LoyaltyAccount" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_LoyaltyAccount" ON "LoyaltyAccount";
CREATE POLICY "tenant_isolation_policy_LoyaltyAccount" ON "LoyaltyAccount"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "LoyaltyTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LoyaltyTransaction" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_LoyaltyTransaction" ON "LoyaltyTransaction";
CREATE POLICY "tenant_isolation_policy_LoyaltyTransaction" ON "LoyaltyTransaction"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "GiftCard" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GiftCard" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_GiftCard" ON "GiftCard";
CREATE POLICY "tenant_isolation_policy_GiftCard" ON "GiftCard"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "GiftCardTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GiftCardTransaction" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_GiftCardTransaction" ON "GiftCardTransaction";
CREATE POLICY "tenant_isolation_policy_GiftCardTransaction" ON "GiftCardTransaction"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "ReplenishmentPolicy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReplenishmentPolicy" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_ReplenishmentPolicy" ON "ReplenishmentPolicy";
CREATE POLICY "tenant_isolation_policy_ReplenishmentPolicy" ON "ReplenishmentPolicy"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "StockRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockRequest" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_StockRequest" ON "StockRequest";
CREATE POLICY "tenant_isolation_policy_StockRequest" ON "StockRequest"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "PosTestRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PosTestRun" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy_PosTestRun" ON "PosTestRun";
CREATE POLICY "tenant_isolation_policy_PosTestRun" ON "PosTestRun"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));


const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const username = process.env.APP_DB_USERNAME || 'didim_app_user';
    const password = process.env.APP_DB_PASSWORD || 'DidimSecureAppPass2026_Rotated32Chars';

    console.log('🔒 Provisioning didim_app_user...');
    await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${username}') THEN
            CREATE ROLE "${username}" WITH LOGIN PASSWORD '${password}';
        ELSE
            ALTER ROLE "${username}" WITH LOGIN PASSWORD '${password}';
        END IF;
    END $$;
  `);

    await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO "${username}";`);
    await prisma.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${username}";`);
    await prisma.$executeRawUnsafe(`REVOKE UPDATE, DELETE ON "AuditLog" FROM "${username}";`);
    await prisma.$executeRawUnsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${username}";`);

    const sqlStatements = [
        // 1. StockMovement Immutability
        `CREATE OR REPLACE FUNCTION prevent_completed_movement_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki Stok Hareketi veritabanı seviyesinde korumalıdır. Güncellenemez veya silinemez. Düzeltme için Reversal hareketi oluşturunuz.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_stock_movement_update ON "StockMovement";`,
        `CREATE TRIGGER trg_protect_stock_movement_update
    BEFORE UPDATE OR DELETE ON "StockMovement"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_movement_mutation();`,

        // 2. StockMovementItem Immutability
        `CREATE OR REPLACE FUNCTION prevent_completed_movement_item_mutation()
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
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_stock_movement_item_mutation ON "StockMovementItem";`,
        `CREATE TRIGGER trg_protect_stock_movement_item_mutation
    BEFORE UPDATE OR DELETE ON "StockMovementItem"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_movement_item_mutation();`,

        // 3. GoodsReceipt Immutability
        `CREATE OR REPLACE FUNCTION prevent_completed_goods_receipt_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki Mal Kabul İrsaliyesi değiştirilemez veya silinemez. Düzeltme için Tedarikçi İadesi oluşturunuz.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_completed_goods_receipt_mutation ON "GoodsReceipt";`,
        `CREATE TRIGGER trg_protect_completed_goods_receipt_mutation
    BEFORE UPDATE OR DELETE ON "GoodsReceipt"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_goods_receipt_mutation();`,

        // 4. GoodsReceiptItem Immutability
        `CREATE OR REPLACE FUNCTION prevent_completed_goods_receipt_item_mutation()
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
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_completed_goods_receipt_item_mutation ON "GoodsReceiptItem";`,
        `CREATE TRIGGER trg_protect_completed_goods_receipt_item_mutation
    BEFORE UPDATE OR DELETE ON "GoodsReceiptItem"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_goods_receipt_item_mutation();`,

        // 5. SupplierReturn Immutability
        `CREATE OR REPLACE FUNCTION prevent_completed_supplier_return_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki Tedarikçi İadesi değiştirilemez veya silinemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_completed_supplier_return_mutation ON "SupplierReturn";`,
        `CREATE TRIGGER trg_protect_completed_supplier_return_mutation
    BEFORE UPDATE OR DELETE ON "SupplierReturn"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_supplier_return_mutation();`,

        // 6. MatchResultSnapshot Immutability
        `CREATE OR REPLACE FUNCTION prevent_matched_invoice_snapshot_mutation()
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
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_matched_invoice_snapshot_mutation ON "MatchResultSnapshot";`,
        `CREATE TRIGGER trg_protect_matched_invoice_snapshot_mutation
    BEFORE UPDATE OR DELETE ON "MatchResultSnapshot"
    FOR EACH ROW EXECUTE FUNCTION prevent_matched_invoice_snapshot_mutation();`,

        // 7. PurchaseOrder Immutability
        `CREATE OR REPLACE FUNCTION prevent_closed_purchase_order_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'CLOSED' OR OLD.status::text = 'FULLY_RECEIVED') THEN
            RAISE EXCEPTION 'Kapatılmış veya tam teslim alınmış Satın Alma Siparişi değiştirilemez veya silinemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_closed_purchase_order_mutation ON "PurchaseOrder";`,
        `CREATE TRIGGER trg_protect_closed_purchase_order_mutation
    BEFORE UPDATE OR DELETE ON "PurchaseOrder"
    FOR EACH ROW EXECUTE FUNCTION prevent_closed_purchase_order_mutation();`,

        // 9. Sale Immutability Trigger
        `CREATE OR REPLACE FUNCTION prevent_completed_sale_mutation()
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
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_completed_sale_mutation ON "Sale";`,
        `CREATE TRIGGER trg_protect_completed_sale_mutation
    BEFORE UPDATE OR DELETE ON "Sale"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_sale_mutation();`,

        // 10. SaleItem Immutability Trigger (Prevent INSERT, UPDATE, DELETE on COMPLETED Sales)
        `CREATE OR REPLACE FUNCTION prevent_completed_sale_item_mutation()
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
    $$ LANGUAGE plpgsql;`,

        `DROP TRIGGER IF EXISTS trg_protect_completed_sale_item_mutation ON "SaleItem";`,
        `CREATE TRIGGER trg_protect_completed_sale_item_mutation
    BEFORE INSERT OR UPDATE OR DELETE ON "SaleItem"
    FOR EACH ROW EXECUTE FUNCTION prevent_completed_sale_item_mutation();`
    ];

    console.log('⚡ Executing Immutability Triggers SQL...');
    for (const stmt of sqlStatements) {
        await prisma.$executeRawUnsafe(stmt);
    }

    const rlsTables = [
        'Company', 'Branch', 'Warehouse', 'Location', 'User', 'Role', 'Product', 'ProductVariant',
        'StockBalance', 'StockMovement', 'StockMovementItem', 'PurchaseOrder', 'PurchaseOrderItem',
        'GoodsReceipt', 'GoodsReceiptItem', 'SupplierReturn', 'SupplierReturnItem', 'InvoiceRecord',
        'InvoiceItem', 'MatchResultSnapshot', 'DocumentSequence', 'CountSession', 'CountItem',
        'CashRegister', 'RegisterSession', 'Sale', 'SaleItem', 'SalesReturn', 'SalesReturnItem', 'Payment',
        'ReceiptPrintLog', 'SyncOperation', 'Device',
        'LabelTemplate', 'SystemSetting', 'Barcode', 'BarcodeSequence', 'PrintJob', 'PrintJobItem',
        'OperationDraft', 'OperationDraftItem', 'DraftScanEvent', 'AuditLog', 'Supplier', 'Category', 'Brand',
        'Notification', 'NotificationPreference', 'SavedFilter', 'ReportJob', 'Customer', 'CashMovement',
        'Campaign', 'ManagerApproval', 'CustomerGroup', 'PriceList', 'PriceHistory',
        'PriceChangeRequest', 'LoyaltyAccount', 'LoyaltyTransaction', 'GiftCard', 'GiftCardTransaction',
        'ReplenishmentPolicy', 'StockRequest', 'PosTestRun'
    ];

    console.log('🛡️ Applying RLS Policies...');
    for (const t of rlsTables) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);
        await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" FORCE ROW LEVEL SECURITY;`);
        await prisma.$executeRawUnsafe(`DROP POLICY IF EXISTS "tenant_isolation_policy_${t}" ON "${t}";`);
        await prisma.$executeRawUnsafe(`
      CREATE POLICY "tenant_isolation_policy_${t}" ON "${t}"
      FOR ALL
      TO "${username}"
      USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
      WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));
    `);
    }

    console.log('✅ ALL RLS POLICIES & IMMUTABILITY TRIGGERS SUCCESSFULLY APPLIED!');
}

main().catch(console.error).finally(() => prisma.$disconnect());

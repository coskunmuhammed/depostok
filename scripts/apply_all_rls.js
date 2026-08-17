const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function run() {
  const rlsTables = [
    'Company', 'Branch', 'Warehouse', 'Location', 'User', 'Role', 'Product', 'ProductVariant',
    'StockBalance', 'StockMovement', 'StockMovementItem', 'PurchaseOrder', 'PurchaseOrderItem',
    'GoodsReceipt', 'GoodsReceiptItem', 'SupplierReturn', 'SupplierReturnItem', 'InvoiceRecord',
    'InvoiceItem', 'MatchResultSnapshot', 'DocumentSequence', 'CountSession', 'CountItem',
    'Sale', 'SaleItem', 'SalesReturn', 'SalesReturnItem', 'Payment', 'SyncOperation', 'Device',
    'LabelTemplate', 'SystemSetting', 'Barcode', 'BarcodeSequence', 'PrintJob', 'PrintJobItem',
    'OperationDraft', 'OperationDraftItem', 'DraftScanEvent', 'AuditLog', 'Supplier', 'Category', 'Brand',
    'Notification', 'NotificationPreference', 'SavedFilter', 'ReportJob'
  ];

  const username = process.env.APP_DB_USERNAME || 'didim_app_user';
  const password = process.env.APP_DB_PASSWORD || 'DidimSecureAppPass2026_Rotated32Chars';

  console.log(`🔒 Provisioning role ${username}...`);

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

  await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO "${username}"`);
  await prisma.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${username}"`);
  await prisma.$executeRawUnsafe(`REVOKE UPDATE, DELETE ON "AuditLog" FROM "${username}"`);
  await prisma.$executeRawUnsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${username}"`);

  console.log('⚡ Applying Immutability Triggers...');

  const triggerStatements = [
    `CREATE OR REPLACE FUNCTION prevent_completed_movement_mutation() RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki Stok Hareketi veritabanı seviyesinde korumalıdır.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_stock_movement_update ON "StockMovement";`,
    `CREATE TRIGGER trg_protect_stock_movement_update BEFORE UPDATE OR DELETE ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION prevent_completed_movement_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_completed_movement_item_mutation() RETURNS TRIGGER AS $$
    DECLARE parent_status text;
    BEGIN
        SELECT status::text INTO parent_status FROM "StockMovement" WHERE id = OLD."movementId";
        IF (parent_status = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED stok hareketine bağlı olan kalemler değiştirilemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_stock_movement_item_mutation ON "StockMovementItem";`,
    `CREATE TRIGGER trg_protect_stock_movement_item_mutation BEFORE UPDATE OR DELETE ON "StockMovementItem" FOR EACH ROW EXECUTE FUNCTION prevent_completed_movement_item_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_completed_goods_receipt_mutation() RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki Mal Kabul İrsaliyesi değiştirilemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_completed_goods_receipt_mutation ON "GoodsReceipt";`,
    `CREATE TRIGGER trg_protect_completed_goods_receipt_mutation BEFORE UPDATE OR DELETE ON "GoodsReceipt" FOR EACH ROW EXECUTE FUNCTION prevent_completed_goods_receipt_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_completed_goods_receipt_item_mutation() RETURNS TRIGGER AS $$
    DECLARE parent_status text;
    BEGIN
        SELECT status::text INTO parent_status FROM "GoodsReceipt" WHERE id = OLD."receiptId";
        IF (parent_status = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki irsaliye kalemleri değiştirilemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_completed_goods_receipt_item_mutation ON "GoodsReceiptItem";`,
    `CREATE TRIGGER trg_protect_completed_goods_receipt_item_mutation BEFORE UPDATE OR DELETE ON "GoodsReceiptItem" FOR EACH ROW EXECUTE FUNCTION prevent_completed_goods_receipt_item_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_completed_supplier_return_mutation() RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'COMPLETED') THEN
            RAISE EXCEPTION 'COMPLETED durumundaki Tedarikçi İadesi değiştirilemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_completed_supplier_return_mutation ON "SupplierReturn";`,
    `CREATE TRIGGER trg_protect_completed_supplier_return_mutation BEFORE UPDATE OR DELETE ON "SupplierReturn" FOR EACH ROW EXECUTE FUNCTION prevent_completed_supplier_return_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_matched_invoice_snapshot_mutation() RETURNS TRIGGER AS $$
    DECLARE inv_status text;
    BEGIN
        SELECT status::text INTO inv_status FROM "InvoiceRecord" WHERE id = OLD."invoiceId";
        IF (inv_status = 'MATCHED') THEN
            RAISE EXCEPTION 'MATCHED durumundaki Fatura Eşleştirme Snapshot kaydı silinemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_matched_invoice_snapshot_mutation ON "MatchResultSnapshot";`,
    `CREATE TRIGGER trg_protect_matched_invoice_snapshot_mutation BEFORE UPDATE OR DELETE ON "MatchResultSnapshot" FOR EACH ROW EXECUTE FUNCTION prevent_matched_invoice_snapshot_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_closed_purchase_order_mutation() RETURNS TRIGGER AS $$
    BEGIN
        IF (OLD.status::text = 'CLOSED' OR OLD.status::text = 'FULLY_RECEIVED') THEN
            RAISE EXCEPTION 'Kapatılmış Satın Alma Siparişi değiştirilemez.';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_closed_purchase_order_mutation ON "PurchaseOrder";`,
    `CREATE TRIGGER trg_protect_closed_purchase_order_mutation BEFORE UPDATE OR DELETE ON "PurchaseOrder" FOR EACH ROW EXECUTE FUNCTION prevent_closed_purchase_order_mutation();`,

    `CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
    BEGIN
        RAISE EXCEPTION 'AuditLog verileri değiştirilemez.';
    END;
    $$ LANGUAGE plpgsql;`,

    `DROP TRIGGER IF EXISTS trg_protect_audit_log_mutation ON "AuditLog";`,
    `CREATE TRIGGER trg_protect_audit_log_mutation BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();`
  ];

  for (const stmt of triggerStatements) {
    await prisma.$executeRawUnsafe(stmt);
  }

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

  console.log('✅ ALL RLS & IMMUTABILITY TRIGGERS APPLIED SUCCESSFULLY!');
}

run().catch(console.error).finally(() => prisma.$disconnect());

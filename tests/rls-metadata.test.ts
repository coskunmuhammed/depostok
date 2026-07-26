import { describe, it, expect, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

describe('PostgreSQL Automated RLS & Immutability Metadata Security Audit Test', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('1. Should dynamically discover ALL public schema tables containing tenantId and verify RLS ENABLED & FORCED', async () => {
    const discoveredTenantTables: Array<{ table_name: string }> = await prisma.$queryRawUnsafe(`
      SELECT table_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND column_name = 'tenantId'
      ORDER BY table_name ASC;
    `);

    const tableNames = discoveredTenantTables.map((t) => t.table_name);
    expect(tableNames.length, 'Sistemde en az 30 tenant izolasyonlu tablo olmalıdır').toBeGreaterThan(30);

    const rlsCatalog: Array<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }> = await prisma.$queryRawUnsafe(`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relname IN (${tableNames.map((t) => `'${t}'`).join(',')});
    `);

    expect(rlsCatalog.length).toBe(tableNames.length);

    for (const row of rlsCatalog) {
      expect(row.relrowsecurity, `Table ${row.relname} must have RLS ENABLED`).toBe(true);
      expect(row.relforcerowsecurity, `Table ${row.relname} must have RLS FORCED`).toBe(true);
    }
  });

  it('2. Should verify RLS Policies exist with BOTH USING and WITH CHECK clauses for ALL dynamically discovered tenant tables', async () => {
    const discoveredTenantTables: Array<{ table_name: string }> = await prisma.$queryRawUnsafe(`
      SELECT table_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND column_name = 'tenantId'
      ORDER BY table_name ASC;
    `);

    const tableNames = discoveredTenantTables.map((t) => t.table_name);

    const policyCatalog: Array<{ tablename: string; policyname: string; qual: string; with_check: string }> = await prisma.$queryRawUnsafe(`
      SELECT tablename, policyname, qual, with_check
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (${tableNames.map((t) => `'${t}'`).join(',')});
    `);

    const coveredTables = new Set(policyCatalog.map((p) => p.tablename));

    for (const tableName of tableNames) {
      expect(coveredTables.has(tableName), `Table ${tableName} must have at least one RLS policy registered`).toBe(true);
    }

    for (const policy of policyCatalog) {
      expect(policy.qual, `Policy ${policy.policyname} on ${policy.tablename} must have USING clause`).not.toBeNull();
      expect(policy.with_check, `Policy ${policy.policyname} on ${policy.tablename} must have WITH CHECK clause`).not.toBeNull();
    }
  });

  it('3. Should verify PostgreSQL Immutability Triggers exist on operational models', async () => {
    const triggers: Array<{ trigger_name: string; event_object_table: string }> = await prisma.$queryRawUnsafe(`
      SELECT trigger_name, event_object_table
      FROM information_schema.triggers
      WHERE event_object_schema = 'public'
        AND trigger_name IN (
          'trg_protect_stock_movement_update',
          'trg_protect_stock_movement_item_mutation',
          'trg_protect_completed_goods_receipt_mutation',
          'trg_protect_completed_goods_receipt_item_mutation',
          'trg_protect_completed_supplier_return_mutation',
          'trg_protect_matched_invoice_snapshot_mutation',
          'trg_protect_closed_purchase_order_mutation',
          'trg_protect_audit_log_mutation'
        );
    `);

    const triggerNames = triggers.map((t) => t.trigger_name);
    expect(triggerNames).toContain('trg_protect_stock_movement_update');
    expect(triggerNames).toContain('trg_protect_stock_movement_item_mutation');
    expect(triggerNames).toContain('trg_protect_completed_goods_receipt_mutation');
    expect(triggerNames).toContain('trg_protect_completed_goods_receipt_item_mutation');
    expect(triggerNames).toContain('trg_protect_completed_supplier_return_mutation');
    expect(triggerNames).toContain('trg_protect_matched_invoice_snapshot_mutation');
    expect(triggerNames).toContain('trg_protect_closed_purchase_order_mutation');
    expect(triggerNames).toContain('trg_protect_audit_log_mutation');
  });
});

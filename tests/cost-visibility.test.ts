// Intent: no answer gives a user without COST_VIEW ("Maliyet görme") a product's purchase price or a variant's
// cost price, cashiers included, while a user holding COST_VIEW still gets them. Before this, a cashier read both
// from the product list, stock, stock request and sale answers, and the CSV export and the import preview wrote
// them out to anyone allowed to use those. Goods receipt and supplier return stock movement lines price the goods at
// what the store paid, so they count as a cost too. The home page summary's stock cost totals and the retail figures'
// gross profit are worked out from those costs, so they are left out too (decided 15 December 2026, see docs/KARARLAR.md).
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { NextRequest } from 'next/server';
import { GET as listProducts } from '../src/app/api/product/route';
import { GET as listBalances } from '../src/app/api/v1/stock/balances/route';
import { GET as listMovements } from '../src/app/api/v1/stock/movements/route';
import { GET as listStockRequests } from '../src/app/api/v1/stock-requests/route';
import { GET as saleDetail } from '../src/app/api/v1/sales/[id]/route';
import { GET as productDetails } from '../src/app/api/v1/products/[id]/details/route';
import { POST as completeSale } from '../src/app/api/v1/sales/complete/route';
import { POST as exportReport } from '../src/app/api/v1/reports/export/route';
import { POST as importProducts } from '../src/app/api/v1/import/products/route';
import { GET as dashboardSummary } from '../src/app/api/v1/dashboard/summary/route';
import { GET as retailFigures } from '../src/app/api/v1/analytics/retail/route';
import { signJWTToken } from '../src/lib/auth';
import { createGoodsReceipt, completeGoodsReceipt } from '../src/lib/services/goods-receipt-service';
import { createSupplierReturn, completeSupplierReturn } from '../src/lib/services/supplier-return-service';
import { runAsTenant } from '../src/lib/prisma';
import { DEFAULT_ROLE_PERMISSIONS } from '../src/lib/permissions';

const db = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });

const COST_KEYS = ['purchasePrice', 'costPrice', 'costPriceSnapshot'];

/** Every path in a JSON answer whose key is a cost field. */
function costPaths(value: unknown, at = '$'): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => costPaths(v, `${at}[${i}]`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) => [
    ...(COST_KEYS.includes(key) ? [`${at}.${key}`] : []),
    ...costPaths(v, `${at}.${key}`),
  ]);
}

const noParams = { params: Promise.resolve({}) };

describe('Purchase and cost prices in answers', () => {
  const stamp = Date.now();
  const sku = `PANT-${stamp}`;
  let tenantId: string;
  let registerId: string;
  let sessionId: string;
  let soldVariantId: string;
  let productId: string;
  let tokens: Record<'cashier' | 'costCashier' | 'clerk' | 'costClerk', string>;
  let saleId: string;

  beforeAll(async () => {
    const tenant = await db.tenant.create({ data: { name: 'Cost Visibility Tenant', code: `TENANT-COST-${stamp}` } });
    tenantId = tenant.id;
    const company = await db.company.create({ data: { tenantId, name: 'Ege Mağazacılık A.Ş.' } });
    const branch = await db.branch.create({ data: { tenantId, companyId: company.id, name: 'Didim Şube', code: `SUBE-${stamp}` } });
    const warehouse = await db.warehouse.create({
      data: { tenantId, branchId: branch.id, name: 'Mağaza Deposu', code: `WH-${stamp}`, type: 'STORE' },
    });
    const shelf = await db.location.create({
      data: { tenantId, warehouseId: warehouse.id, zone: 'M', aisle: '01', rack: '01', shelf: '01', code: 'M-01-01-01', barcode: `LOC-${stamp}` },
    });
    const register = await db.cashRegister.create({
      data: { tenantId, branchId: branch.id, warehouseId: warehouse.id, defaultLocationId: shelf.id, code: 'KASA-01', name: 'Kasa 1' },
    });
    registerId = register.id;
    const product = await db.product.create({
      data: { tenantId, name: 'Kanvas Pantolon', mainSku: sku, purchasePrice: 200, salePrice: 500, vatRate: 20 },
    });
    productId = product.id;
    // One variant with a cost of its own, one priced by the product's purchase price.
    const sold = await db.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `${sku}-M-BEJ`, size: 'M', color: 'Bej', costPrice: 190 },
    });
    soldVariantId = sold.id;
    const kept = await db.productVariant.create({
      data: { tenantId, productId: product.id, variantSku: `${sku}-L-BEJ`, size: 'L', color: 'Bej' },
    });
    await db.stockBalance.createMany({
      data: [
        { tenantId, locationId: shelf.id, variantId: sold.id, quantity: 10 },
        { tenantId, locationId: shelf.id, variantId: kept.id, quantity: 4 },
      ],
    });

    const permission = (code: string) =>
      db.permission.upsert({ where: { code }, update: {}, create: { code, name: code.replace(/_/g, ' '), category: 'TEST' } });
    const role = async (name: string, codes: string[]) => {
      const permissions = await Promise.all(codes.map(permission));
      return db.role.create({ data: { tenantId, name, rolePermissions: { create: permissions.map((p) => ({ permissionId: p.id })) } } });
    };
    const cashierRole = await role('CASHIER', DEFAULT_ROLE_PERMISSIONS.CASHIER);
    // Exports, imports and the retail figures, as a back-office role may be given them, without COST_VIEW.
    const officeRole = await role('BACK_OFFICE', ['REPORT_EXPORT', 'PRODUCT_CREATE', 'PRODUCT_UPDATE', 'PRICE_UPDATE', 'RETAIL_ANALYTICS_VIEW']);
    const costView = await permission('COST_VIEW');

    const person = async (name: string, roleId: string, roleName: string, withCost: boolean) => {
      const user = await db.user.create({
        data: {
          tenantId,
          name,
          email: `${name.toLowerCase().replace(/[^a-z]/g, '')}-${stamp}@example.com`,
          passwordHash: 'not-used-by-this-test',
          mustChangePassword: false,
          userRoles: { create: { roleId } },
          // As a manager grants one person COST_VIEW on top of their role.
          ...(withCost ? { userPermissions: { create: { permissionId: costView.id, isGranted: true } } } : {}),
        },
      });
      return signJWTToken({ userId: user.id, tenantId, email: user.email, name, roles: [roleName], permissions: [] });
    };
    tokens = {
      cashier: await person('Ayse Demir', cashierRole.id, 'CASHIER', false),
      costCashier: await person('Can Kaya', cashierRole.id, 'CASHIER', true),
      clerk: await person('Elif Sahin', officeRole.id, 'BACK_OFFICE', false),
      costClerk: await person('Deniz Aydin', officeRole.id, 'BACK_OFFICE', true),
    };

    const opener = await db.user.findFirstOrThrow({ where: { tenantId, name: 'Ayse Demir' } });
    sessionId = (await db.registerSession.create({ data: { tenantId, registerId, userId: opener.id, openingCash: 500 } })).id;
    await db.stockRequest.create({
      data: {
        tenantId,
        requestNumber: `TRN-${stamp}`,
        sourceBranchId: branch.id,
        requestedFromWarehouseId: warehouse.id,
        destinationBranchId: branch.id,
        requestedById: opener.id,
        status: 'REQUESTED',
        items: { create: [{ variantId: sold.id, requestedQty: 5 }] },
      },
    });

    // Six more M bought at 185 a piece, two of them sent back at the same price; the receipt's and the return's
    // stock movement lines carry that price.
    const supplier = await db.supplier.create({ data: { tenantId, company: 'Ege Tekstil' } });
    await runAsTenant(tenantId, async () => {
      const receipt = await createGoodsReceipt(tenantId, opener.id, {
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        deliveryNoteNumber: `IRS-${stamp}`,
        items: [{ variantId: sold.id, targetLocationId: shelf.id, deliveredQuantity: 6, acceptedQuantity: 6, unitCostSnapshot: 185 }],
      });
      await completeGoodsReceipt(tenantId, opener.id, { receiptId: receipt.id, idempotencyKey: `IRS-${stamp}` });
      const sentBack = await createSupplierReturn(tenantId, opener.id, {
        supplierId: supplier.id,
        goodsReceiptId: receipt.id,
        warehouseId: warehouse.id,
        reason: 'Dikiş hatası',
        items: [{ variantId: sold.id, sourceLocationId: shelf.id, quantity: 2, unitCostSnapshot: 185 }],
      });
      await completeSupplierReturn(tenantId, opener.id, sentBack.id);
    });
  });

  const history = async (token: string) =>
    (await (await productDetails(get(token, `/api/v1/products/${productId}/details?tab=history`), { params: Promise.resolve({ id: productId }) })).json())
      .data.movements;
  /** One movement type's stock movement lines, in the movement list and in the product's history tab. */
  const linesOf = async (token: string, type: 'MAL_KABUL' | 'TEDARIKCI_IADE') => [
    ...(await (await listMovements(get(token, '/api/v1/stock/movements'), noParams)).json()).data
      .filter((movement: { type: string }) => movement.type === type)
      .flatMap((movement: { items: object[] }) => movement.items),
    ...(await history(token)).filter((line: { movement: { type: string } }) => line.movement.type === type),
  ];

  afterAll(async () => {
    await db.$disconnect();
  });

  const get = (token: string, url: string) => new NextRequest(`http://localhost${url}`, { headers: { Authorization: `Bearer ${token}` } });
  const post = (token: string, url: string, body: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://localhost${url}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });

  it('gives a cashier the product, stock, request and sale answers without any purchase or cost price', async () => {
    const sale = await completeSale(
      post(tokens.cashier, '/api/v1/sales/complete', {
        registerId,
        registerSessionId: sessionId,
        items: [{ variantId: soldVariantId, quantity: 1 }],
        payments: [{ paymentType: 'CASH', amount: 500 }],
      }, { 'x-idempotency-key': `COST-${stamp}` }),
      noParams
    );
    expect(sale.status).toBe(200);
    const saleBody = await sale.json();
    saleId = saleBody.data.id;

    const answers = {
      'sale completion': saleBody,
      products: await (await listProducts(get(tokens.cashier, '/api/product'), noParams)).json(),
      balances: await (await listBalances(get(tokens.cashier, '/api/v1/stock/balances'), noParams)).json(),
      movements: await (await listMovements(get(tokens.cashier, '/api/v1/stock/movements'), noParams)).json(),
      'stock requests': await (await listStockRequests(get(tokens.cashier, '/api/v1/stock-requests'), noParams)).json(),
      'sale detail': await (await saleDetail(get(tokens.cashier, `/api/v1/sales/${saleId}`), { params: Promise.resolve({ id: saleId }) })).json(),
      'product history': await history(tokens.cashier),
    };
    for (const [name, body] of Object.entries(answers)) {
      expect(JSON.stringify(body), name).toContain(`${sku}-M-BEJ`);
      expect(costPaths(body), name).toEqual([]);
    }

    // Leaving the price out of the answer does not stop the sale from recording it.
    const line = await db.saleItem.findFirstOrThrow({ where: { saleId } });
    expect(line.costPriceSnapshot?.toString()).toBe('190');

    for (const type of ['MAL_KABUL', 'TEDARIKCI_IADE'] as const) {
      const lines = await linesOf(tokens.cashier, type);
      expect(lines, type).toHaveLength(2);
      for (const line of lines) {
        expect(line, type).not.toHaveProperty('unitPrice');
        expect(line, type).not.toHaveProperty('lineTotal');
      }
    }
  });

  it('gives a user granted COST_VIEW the same answers with the prices', async () => {
    const products = (await (await listProducts(get(tokens.costCashier, '/api/product'), noParams)).json()).data;
    const product = products.find((p: { mainSku: string }) => p.mainSku === sku);
    expect(product.purchasePrice).toBe('200');
    expect(product.variants.find((v: { size: string }) => v.size === 'M').costPrice).toBe('190');

    const requests = (await (await listStockRequests(get(tokens.costCashier, '/api/v1/stock-requests'), noParams)).json()).data;
    expect(requests[0].items[0].variant.costPrice).toBe('190');
    expect(requests[0].items[0].variant.product.purchasePrice).toBe('200');

    const detail = await (await saleDetail(get(tokens.costCashier, `/api/v1/sales/${saleId}`), { params: Promise.resolve({ id: saleId }) })).json();
    expect(detail.data.items[0].costPriceSnapshot).toBe('190');

    // 6 pieces received at 185, 2 sent back at 185.
    const received = await linesOf(tokens.costCashier, 'MAL_KABUL');
    expect(received).toHaveLength(2);
    for (const line of received) {
      expect(line.unitPrice).toBe('185');
      expect(line.lineTotal).toBe('1110');
    }
    const returned = await linesOf(tokens.costCashier, 'TEDARIKCI_IADE');
    expect(returned).toHaveLength(2);
    for (const line of returned) {
      expect(line.unitPrice).toBe('185');
      expect(line.lineTotal).toBe('370');
    }
  });

  it('writes the stock valuation CSV with its cost columns only for COST_VIEW', async () => {
    const csv = async (token: string) => {
      const response = await exportReport(post(token, '/api/v1/reports/export', { reportType: 'STOCK_VALUATION', format: 'CSV' }), noParams);
      expect(response.status).toBe(200);
      const [header, ...rows] = (await response.text()).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
      return { header, row: rows.find((r) => r.includes(`${sku}-L-BEJ`)) };
    };

    const without = await csv(tokens.clerk);
    expect(without.header).toBe('"Ürün Adı";"Ana SKU";"Varyant SKU";"Beden";"Renk";"Depo";"Raf Kodu";"Miktar";"Rezerve Miktar"');
    expect(without.row).toBe(`"Kanvas Pantolon";"${sku}";"${sku}-L-BEJ";"L";"Bej";"Mağaza Deposu";"M-01-01-01";"4";"0"`);

    const withCost = await csv(tokens.costClerk);
    expect(withCost.header).toBe(`${without.header};"Birim Maliyet (TL)";"Toplam Stok Maliyeti (TL)"`);
    // The variant has no cost of its own, so 4 pieces at the product's purchase price of 200.
    expect(withCost.row).toBe(`${without.row};"200,00";"800,00"`);
  });

  it('names the stored purchase price in the import preview only to COST_VIEW', async () => {
    const file = ['Ürün Kodu;Ürün Adı;Marka;Kategori;Beden;Renk;Barkod;Alış Fiyatı;Satış Fiyatı;KDV %', `${sku};Kanvas Pantolon;;;L;Bej;;210;500;20`].join('\r\n');
    const preview = async (token: string) => {
      const form = new FormData();
      form.set('file', new File([file], 'urunler.csv'));
      form.set('mode', 'preview');
      const response = await importProducts(
        new NextRequest('http://localhost/api/v1/import/products', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form }),
        noParams
      );
      expect(response.status).toBe(200);
      return (await response.json()).data.rows.map((row: { messages: string[] }) => row.messages);
    };

    expect(await preview(tokens.clerk)).toEqual([['Yeni alış fiyatı: 210']]);
    expect(await preview(tokens.costClerk)).toEqual([['Alış fiyatı: 200 → 210']]);
    const kept = await db.productVariant.findFirstOrThrow({ where: { tenantId, variantSku: `${sku}-L-BEJ` } });
    expect(kept.costPrice).toBeNull();
  });

  it('leaves the stock cost totals out of the home page summary without COST_VIEW', async () => {
    const summary = async (token: string) =>
      (await (await dashboardSummary(get(token, '/api/v1/dashboard/summary'), noParams)).json()).data;

    // 13 M left (10, 6 received, 2 sent back, 1 sold) and 4 L, all on sale at 500.
    const without = await summary(tokens.cashier);
    expect(without.potentialSalesValue).toBe(8500);
    for (const key of ['totalStockCost', 'categoryDistribution', 'brandDistribution']) expect(without).not.toHaveProperty(key);

    // 13 M at the variant's own cost of 190 and 4 L at the product's purchase price of 200.
    const withCost = await summary(tokens.costCashier);
    expect(withCost.totalStockCost).toBe(3270);
    expect(withCost.categoryDistribution).toEqual([{ name: 'Diğer / Kategorisiz', value: 3270 }]);
    expect(withCost.brandDistribution).toEqual([{ name: 'Markasız', value: 3270 }]);
  });

  it('leaves the gross profit out of the retail figures without COST_VIEW', async () => {
    const figures = async (token: string) =>
      (await (await retailFigures(get(token, '/api/v1/analytics/retail'), noParams)).json()).data;

    // The one sale: an M sold at 500 that cost 190.
    const without = await figures(tokens.clerk);
    expect(without.netSales).toBe(500);
    for (const key of ['grossMarginAmount', 'grossMarginPercent']) expect(without).not.toHaveProperty(key);

    const withCost = await figures(tokens.costClerk);
    expect(withCost.grossMarginAmount).toBe(310);
    expect(withCost.grossMarginPercent).toBe(62);
  });
});

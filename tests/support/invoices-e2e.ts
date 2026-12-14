// Invoices to look at in the browser, made through the app's own API, and the way to their detail panel.
import { expect, type APIRequestContext, type Page } from '@playwright/test';

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

export async function data(response: Awaited<ReturnType<APIRequestContext['get']>>) {
  const body: any = await response.json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  return body.data;
}

// An approved and fully received order: 10 shirts at 180 with 100 off the line, unless `shirtLine` orders them
// otherwise, and 5 shorts at 90, VAT 20%.
export async function receivedOrder(api: APIRequestContext, shirtLine = { orderedQuantity: 10, unitCost: 180, discountAmount: 100 }) {
  const supplier = await data(await api.post('/api/supplier', { data: { company: `Ege Tekstil ${unique()}` } }));
  const warehouses = await data(await api.get('/api/v1/warehouses'));
  const warehouse = warehouses.find((w: any) => w.code === 'DEPO-MAIN');
  const locations = await data(await api.get(`/api/location?warehouseId=${warehouse.id}`));
  const location = locations.find((l: any) => l.code === 'A-01-01-01');

  const variant = async (name: string, color: string, cost: number) => {
    const product = await data(
      await api.post('/api/product', { data: { name, mainSku: `FRK-${unique()}`, purchasePrice: cost, salePrice: cost * 2 } })
    );
    const variants = await data(
      await api.post('/api/product/generate-variants', { data: { productId: product.id, sizes: ['M'], colors: [color] } })
    );
    return variants[0];
  };
  const shirt = await variant('Keten Gömlek', 'Beyaz', 180);
  const shorts = await variant('Kanvas Şort', 'Lacivert', 90);

  const order = await data(
    await api.post('/api/v1/purchase-orders', {
      data: {
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        items: [
          { variantId: shirt.id, ...shirtLine, vatRate: 20 },
          { variantId: shorts.id, orderedQuantity: 5, unitCost: 90, vatRate: 20 },
        ],
      },
    })
  );
  await data(await api.post(`/api/v1/purchase-orders/${order.id}/approve`));

  const lines = [shirt, shorts].map((v) => order.items.find((i: any) => i.variantId === v.id));
  const receipt = await data(
    await api.post('/api/v1/goods-receipts', {
      data: {
        supplierId: supplier.id,
        purchaseOrderId: order.id,
        warehouseId: warehouse.id,
        deliveryNoteNumber: `IRS-${unique()}`,
        items: lines.map((line: any) => ({
          variantId: line.variantId,
          purchaseOrderItemId: line.id,
          targetLocationId: location.id,
          deliveredQuantity: line.orderedQuantity,
          acceptedQuantity: line.orderedQuantity,
          unitCostSnapshot: Number(line.unitCost),
        })),
      },
    })
  );
  await data(
    await api.post(`/api/v1/goods-receipts/${receipt.id}/complete`, { headers: { 'x-idempotency-key': `E2E-${receipt.id}` } })
  );
  const received = (await data(await api.get('/api/v1/goods-receipts'))).find((r: any) => r.id === receipt.id);

  return { supplier, order, receipt: received, lines };
}

/** Records an invoice for the order as billed line by line; `shirtAs` changes what the shirt line charges. */
export async function invoice(
  api: APIRequestContext,
  o: Awaited<ReturnType<typeof receivedOrder>>,
  shirtAs: { invoicedQuantity?: number; unitPrice?: number; discountAmount?: number; vatRate?: number },
  { match = true } = {}
) {
  const number = `FTR-${unique()}`;
  const created = await data(
    await api.post('/api/v1/invoices', {
      data: {
        supplierInvoiceNumber: number,
        supplierId: o.supplier.id,
        purchaseOrderId: o.order.id,
        goodsReceiptId: o.receipt.id,
        invoiceDate: '2026-12-14',
        items: o.lines.map((line: any, index: number) => ({
          variantId: line.variantId,
          purchaseOrderItemId: line.id,
          goodsReceiptItemId: o.receipt.items.find((i: any) => i.variantId === line.variantId).id,
          invoicedQuantity: line.orderedQuantity,
          unitPrice: Number(line.unitCost),
          vatRate: 20,
          ...(index === 0 ? shirtAs : {}),
        })),
      },
    })
  );
  if (match) await data(await api.post(`/api/v1/invoices/${created.id}/match`));
  return { id: created.id as string, number };
}

export const listRow = (page: Page, number: string) => page.getByRole('row').filter({ hasText: number });

export async function openPanel(page: Page, number: string) {
  await page.goto('/invoices');
  // The supplier cell, not the number button: the whole row opens the panel.
  await listRow(page, number).getByRole('cell').nth(1).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('heading', { name: number })).toBeVisible();
  return panel;
}

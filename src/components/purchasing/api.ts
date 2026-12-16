import { api } from '@/lib/client/api';

export function postJson<T = any>(url: string, payload?: unknown, headers?: Record<string, string>) {
  return api<T>(url, {
    method: 'POST',
    headers,
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
}

export interface VariantOption {
  id: string;
  productId: string;
  label: string;
  sku: string;
  barcodes: string[];
  /** Null when the server left the purchase and cost price out, for a user without COST_VIEW. */
  cost: number | null;
  vatRate: number;
  stock: { locationId: string; locationCode: string; warehouseId: string; available: number }[];
}

export async function fetchVariantOptions(): Promise<VariantOption[]> {
  const products = await api<any[]>('/api/product');
  return products.flatMap((product) =>
    product.variants
      .filter((v: any) => v.status === 'ACTIVE')
      .map((v: any) => ({
        id: v.id,
        productId: product.id,
        label: `${product.name} (${v.color} - ${v.size}) · ${v.variantSku}`,
        sku: v.variantSku,
        barcodes: v.barcodes.map((b: any) => b.code),
        cost: v.costPrice != null ? Number(v.costPrice) : product.purchasePrice != null ? Number(product.purchasePrice) : null,
        vatRate: Number(product.vatRate ?? 20),
        stock: v.stockBalances.map((b: any) => ({
          locationId: b.locationId,
          locationCode: b.location.code,
          warehouseId: b.location.warehouseId,
          available: b.quantity - b.reservedQty,
        })),
      }))
  );
}

// Matches the server's line arithmetic in purchase-order-service and invoice-matching-service.
export function lineTotal(quantity: number, unitPrice: number, vatRate: number, discount = 0) {
  return (quantity * unitPrice - discount) * (1 + vatRate / 100);
}

// Invoice matching expects the order line's net amount, discount included, in proportion to the quantity
// invoiced, so an invoice for part of an order line carries the same share of its discount. Rounded to cents,
// as the invoice stores it.
export function discountShare(orderDiscount: number, orderedQuantity: number, quantity: number) {
  if (orderedQuantity <= 0) return 0;
  return Math.round(((orderDiscount * quantity) / orderedQuantity) * 100) / 100;
}

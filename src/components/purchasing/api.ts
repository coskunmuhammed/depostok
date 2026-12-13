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
  cost: number;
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
        cost: Number(v.costPrice ?? product.purchasePrice ?? 0),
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

'use client';

import React, { useEffect, useState } from 'react';
import type { ReplenishmentSuggestion } from '@/lib/services/replenishment-service';
import { FormField } from '@/components/ui/Tabs';
import { api } from '@/lib/client/api';
import { postJson, fetchVariantOptions, VariantOption } from './api';
import { fieldClass } from './wizard';
import { FormError } from '@/components/ui/FormError';
import { parseMoneyInput, MONEY_INPUT_HINT, UNIT_PRICE_DECIMALS } from '@/lib/utils/currency-parser';

const OPEN_ORDER_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED'];

// Units ordered from suppliers that have not arrived yet, per variant.
function openOrderQuantities(orders: any[]) {
  const totals: Record<string, number> = {};
  for (const order of orders.filter((o) => OPEN_ORDER_STATUSES.includes(o.status))) {
    for (const item of order.items) {
      totals[item.variantId] = (totals[item.variantId] ?? 0) + Math.max(0, item.orderedQuantity - item.receivedQuantity);
    }
  }
  return totals;
}

export function ReplenishmentOrderForm({
  suggestions,
  onCreated,
}: {
  suggestions: ReplenishmentSuggestion[];
  onCreated: (orderNumber: string) => void;
}) {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  // Typed unit costs, for the products whose purchase price the server left out.
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [onOrder, setOnOrder] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Only the mounted run sets the defaults. In development React runs this effect twice; if both runs
    // set them, the run answering second would overwrite quantities typed after the first answered.
    let current = true;
    Promise.all([
      api<any[]>('/api/supplier'),
      api<any[]>('/api/v1/warehouses'),
      fetchVariantOptions(),
      api<any[]>('/api/v1/purchase-orders'),
    ])
      .then(([s, w, v, orders]) => {
        if (!current) return;
        const open = openOrderQuantities(orders);
        setOnOrder(open);
        // What the store is short of after open orders and what the main warehouse can transfer.
        setQuantities(
          Object.fromEntries(
            suggestions.map((x) => [
              x.variantId,
              Math.max(
                0,
                x.targetStock -
                  x.storeAvailableStock -
                  x.incomingTransfers -
                  x.warehouseAvailableStock -
                  (open[x.variantId] ?? 0)
              ),
            ])
          )
        );
        setSuppliers(s);
        setWarehouses(w);
        setVariants(v);
        setWarehouseId(w.find((x) => x.type === 'MAIN_WAREHOUSE')?.id ?? '');
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
    // Defaults are computed once, so a parent re-render cannot overwrite typed quantities.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const costUnknown = (variantId: string) => variants.find((v) => v.id === variantId)?.cost === null;
  const typedCost = (variantId: string) => parseMoneyInput(costs[variantId] ?? '', UNIT_PRICE_DECIMALS);

  const submit = async () => {
    const ordered = suggestions.filter((s) => quantities[s.variantId] > 0);
    if (!supplierId || !warehouseId || ordered.length === 0) {
      setError('Tedarikçi, depo ve en az bir üründe sipariş miktarı gereklidir.');
      return;
    }
    // The order cannot be edited once saved, so an unknown cost is asked for rather than sent as 0.
    const unpriced = ordered.find((s) => costUnknown(s.variantId) && typedCost(s.variantId) === null);
    if (unpriced) {
      setError(
        (costs[unpriced.variantId] ?? '').trim() === ''
          ? `Birim maliyet girin: ${unpriced.variantSku}`
          : `Birim maliyet anlaşılmadı: ${unpriced.variantSku}. ${MONEY_INPUT_HINT}`
      );
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const order = await postJson('/api/v1/purchase-orders', {
        supplierId,
        warehouseId,
        notes: 'İkmal önerisinden oluşturuldu',
        items: ordered.map((s) => {
          const variant = variants.find((v) => v.id === s.variantId);
          if (!variant) throw new Error(`Ürün bilgisi bulunamadı: ${s.variantSku}`);
          return {
            productId: variant.productId,
            variantId: s.variantId,
            orderedQuantity: quantities[s.variantId],
            unitCost: variant.cost ?? typedCost(s.variantId),
            vatRate: variant.vatRate,
          };
        }),
      });
      onCreated(order.orderNumber);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 text-xs">
      <FormError message={error} />
      <FormField label="Tedarikçi Firma" required>
        <select aria-label="Tedarikçi Firma" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={fieldClass}>
          <option value="">-- Tedarikçi seçiniz --</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>{s.company}</option>
          ))}
        </select>
      </FormField>
      <FormField label="Teslim Edilecek Depo" required>
        <select aria-label="Teslim Edilecek Depo" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={fieldClass}>
          <option value="">-- Depo seçiniz --</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
      </FormField>
      <p className="text-slate-500">
        Miktar, mağaza hedefinden mağazadaki, yoldaki, ana depodaki ve açık siparişteki adetler düşülerek önerilir. 0 kalan ürünler siparişe eklenmez.
      </p>
      {suggestions.some((s) => costUnknown(s.variantId)) && (
        <p className="text-amber-700">
          Alış fiyatını görme yetkiniz olmadığı için birim maliyeti siz girin; sipariş bu fiyatla kaydedilir.
        </p>
      )}
      {suggestions.map((s) => (
        <label key={s.variantId} className="flex items-center justify-between gap-3">
          <span>
            <span className="font-bold text-slate-900">{s.productName}</span> ({s.color} - {s.size})
            <span className="block text-slate-500">
              Mağaza {s.storeAvailableStock}, hedef {s.targetStock}, ana depo {s.warehouseAvailableStock}, yolda {s.incomingTransfers}, açık sipariş {onOrder ? (onOrder[s.variantId] ?? 0) : '…'}
            </span>
          </span>
          <input
            type="number"
            min={0}
            aria-label={`Sipariş Miktarı: ${s.variantSku}`}
            disabled={!onOrder}
            value={quantities[s.variantId] ?? 0}
            onChange={(e) => setQuantities({ ...quantities, [s.variantId]: Math.max(0, parseInt(e.target.value) || 0) })}
            className="w-24 border border-slate-300 rounded-lg p-2 font-bold text-slate-900"
          />
          {costUnknown(s.variantId) && (
            <input
              type="text"
              inputMode="decimal"
              placeholder="Birim maliyet ₺"
              aria-label={`Birim Maliyet (₺): ${s.variantSku}`}
              value={costs[s.variantId] ?? ''}
              onChange={(e) => setCosts({ ...costs, [s.variantId]: e.target.value })}
              className="w-28 border border-slate-300 rounded-lg p-2 font-bold text-slate-900"
            />
          )}
        </label>
      ))}
      <div className="flex justify-end pt-3 border-t border-slate-200">
        <button
          type="button"
          disabled={submitting || !onOrder}
          onClick={submit}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50"
        >
          {submitting ? 'Kaydediliyor...' : 'Sipariş Taslağını Kaydet'}
        </button>
      </div>
    </div>
  );
}

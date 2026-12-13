'use client';

import React, { useEffect, useState } from 'react';
import type { ReplenishmentSuggestion } from '@/lib/services/replenishment-service';
import { FormField } from '@/components/ui/Tabs';
import { apiRequest, postJson, fetchVariantOptions, VariantOption } from './api';
import { ErrorBanner, fieldClass } from './wizard';

// What the store is short of and the main warehouse cannot cover by transfer.
const shortfall = (s: ReplenishmentSuggestion) =>
  Math.max(0, s.targetStock - s.storeAvailableStock - s.incomingTransfers - s.warehouseAvailableStock);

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
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries(suggestions.map((s) => [s.variantId, shortfall(s)]))
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([apiRequest<any[]>('/api/supplier'), apiRequest<any[]>('/api/warehouse'), fetchVariantOptions()])
      .then(([s, w, v]) => {
        setSuppliers(s);
        setWarehouses(w);
        setVariants(v);
        setWarehouseId(w.find((x) => x.type === 'MAIN_WAREHOUSE')?.id ?? '');
      })
      .catch((e) => setError(e.message));
  }, []);

  const submit = async () => {
    const ordered = suggestions.filter((s) => quantities[s.variantId] > 0);
    if (!supplierId || !warehouseId || ordered.length === 0) {
      setError('Tedarikçi, depo ve en az bir üründe sipariş miktarı gereklidir.');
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
            unitCost: variant.cost,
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
      <ErrorBanner message={error} />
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
        Miktar, mağaza hedefinden mağazadaki, yoldaki ve ana depodaki stok düşülerek önerilir. 0 kalan ürünler siparişe eklenmez.
      </p>
      {suggestions.map((s) => (
        <label key={s.variantId} className="flex items-center justify-between gap-3">
          <span>
            <span className="font-bold text-slate-900">{s.productName}</span> ({s.color} - {s.size})
            <span className="block text-slate-500">
              Mağaza {s.storeAvailableStock}, hedef {s.targetStock}, ana depo {s.warehouseAvailableStock}, yolda {s.incomingTransfers}
            </span>
          </span>
          <input
            type="number"
            min={0}
            aria-label={`Sipariş Miktarı: ${s.variantSku}`}
            value={quantities[s.variantId] ?? 0}
            onChange={(e) => setQuantities({ ...quantities, [s.variantId]: Math.max(0, parseInt(e.target.value) || 0) })}
            className="w-24 border border-slate-300 rounded-lg p-2 font-bold text-slate-900"
          />
        </label>
      ))}
      <div className="flex justify-end pt-3 border-t border-slate-200">
        <button
          type="button"
          disabled={submitting}
          onClick={submit}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50"
        >
          {submitting ? 'Kaydediliyor...' : 'Sipariş Taslağını Kaydet'}
        </button>
      </div>
    </div>
  );
}

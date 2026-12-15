'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Stepper, FormSection, FormField, StepItem } from '@/components/ui/Tabs';
import { BarcodeInput } from '@/components/ui/ProductAvatar';
import { formatCurrency } from '@/lib/formatters';
import { api } from '@/lib/client/api';
import { postJson, fetchVariantOptions, lineTotal, VariantOption } from './api';
import { WizardFooter, fieldClass, useWizardSteps } from './wizard';
import { FormError } from '@/components/ui/FormError';
import { parseMoneyInput, MONEY_INPUT_HINT, UNIT_PRICE_DECIMALS } from '@/lib/utils/currency-parser';

interface Line {
  variant: VariantOption;
  quantity: number;
  /** The money boxes' text as typed; read with parseMoneyInput. */
  unitCost: string;
  vatRate: number;
  discount: string;
}

/** An empty discount box is no discount; an empty cost box is not a cost. */
const costOf = (line: Line) => parseMoneyInput(line.unitCost, UNIT_PRICE_DECIMALS);
const discountOf = (line: Line) => (line.discount.trim() === '' ? 0 : parseMoneyInput(line.discount));

const STEPS: StepItem[] = [
  { id: 1, title: 'Tedarikçi' },
  { id: 2, title: 'Depo' },
  { id: 3, title: 'Ürün Ekleme' },
  { id: 4, title: 'Miktar & Maliyet' },
  { id: 5, title: 'Vergi & İskonto' },
  { id: 6, title: 'Özet & Onay' },
];

export function PurchaseOrderWizard({ onCreated }: { onCreated: () => void }) {
  const { step, goTo, error, setError, setLoadError } = useWizardSteps();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [barcode, setBarcode] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([api<any[]>('/api/supplier'), api<any[]>('/api/v1/warehouses'), fetchVariantOptions()])
      .then(([s, w, v]) => {
        setSuppliers(s);
        setWarehouses(w);
        setVariants(v);
      })
      .catch((e) => setLoadError(e.message));
  }, [setLoadError]);

  const addVariant = (variant: VariantOption) => {
    setError('');
    setLines((prev) =>
      prev.some((l) => l.variant.id === variant.id)
        ? prev.map((l) => (l.variant.id === variant.id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...prev, { variant, quantity: 1, unitCost: variant.cost === null ? '' : String(variant.cost), vatRate: variant.vatRate, discount: '0' }]
    );
  };

  const scan = (code: string) => {
    const variant = variants.find((v) => v.barcodes.includes(code.trim()) || v.sku === code.trim());
    if (variant) addVariant(variant);
    else setError(`'${code}' barkodu ya da SKU ile eşleşen ürün yok.`);
    setBarcode('');
  };

  const update = (id: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.variant.id === id ? { ...l, ...patch } : l)));

  const supplier = suppliers.find((s) => s.id === supplierId);
  const warehouse = warehouses.find((w) => w.id === warehouseId);
  const total = lines.reduce((sum, l) => sum + lineTotal(l.quantity, costOf(l) ?? 0, l.vatRate, discountOf(l) ?? 0), 0);

  const submit = async () => {
    if (!supplierId || !warehouseId || lines.length === 0) {
      setError('Tedarikçi, depo ve en az bir ürün seçilmelidir.');
      return;
    }
    if (lines.some((l) => l.quantity < 1)) {
      setError('Sipariş miktarı en az 1 olmalıdır.');
      return;
    }
    const unreadable = lines.find((l) => costOf(l) === null || discountOf(l) === null);
    if (unreadable) {
      const field = costOf(unreadable) === null ? 'Birim maliyet' : 'Satır iskontosu';
      setError(`${field} anlaşılmadı: ${unreadable.variant.label}. ${MONEY_INPUT_HINT}`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await postJson('/api/v1/purchase-orders', {
        supplierId,
        warehouseId,
        items: lines.map((l) => ({
          productId: l.variant.productId,
          variantId: l.variant.id,
          orderedQuantity: l.quantity,
          unitCost: costOf(l),
          vatRate: l.vatRate,
          discountAmount: discountOf(l),
        })),
      });
      onCreated();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const numberInput = (line: Line, key: 'quantity' | 'vatRate', label: string) => (
    <label className="block">
      <span className="font-semibold text-[10px]">{label}</span>
      <input
        type="number"
        min={0}
        step={key === 'quantity' ? 1 : 0.01}
        aria-label={`${label}: ${line.variant.sku}`}
        value={line[key]}
        onChange={(e) =>
          update(line.variant.id, {
            [key]: key === 'quantity' ? parseInt(e.target.value) || 0 : parseFloat(e.target.value) || 0,
          })
        }
        className={fieldClass}
      />
    </label>
  );

  const moneyInput = (line: Line, key: 'unitCost' | 'discount', label: string) => (
    <label className="block">
      <span className="font-semibold text-[10px]">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={`${label}: ${line.variant.sku}`}
        value={line[key]}
        onChange={(e) => update(line.variant.id, { [key]: e.target.value })}
        className={fieldClass}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <Stepper steps={STEPS} currentStep={step} onStepClick={goTo} />
      <FormError message={error} />

      {step === 1 && (
        <FormSection title="1. Tedarikçi Seçimi">
          <FormField label="Tedarikçi Firma" required className="sm:col-span-2">
            <select aria-label="Tedarikçi Firma" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={fieldClass}>
              <option value="">-- Tedarikçi seçiniz --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.company}</option>
              ))}
            </select>
          </FormField>
          {suppliers.length === 0 && (
            <p className="sm:col-span-2 text-xs text-slate-500">
              Kayıtlı tedarikçi yok. Önce <a href="/suppliers" className="underline font-semibold">Tedarikçiler</a> sayfasından ekleyin.
            </p>
          )}
        </FormSection>
      )}

      {step === 2 && (
        <FormSection title="2. Teslimat Deposu Seçimi">
          <FormField label="Teslim Edilecek Depo" required className="sm:col-span-2">
            <select aria-label="Teslim Edilecek Depo" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={fieldClass}>
              <option value="">-- Depo seçiniz --</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </FormField>
        </FormSection>
      )}

      {step === 3 && (
        <FormSection title="3. Ürün ve Varyant Seçimi">
          <div className="sm:col-span-2 space-y-3">
            <BarcodeInput value={barcode} onChange={setBarcode} onScan={scan} placeholder="Barkod okutun veya SKU yazın..." />
            <select
              aria-label="Listeden ürün ekle"
              value=""
              onChange={(e) => {
                const variant = variants.find((v) => v.id === e.target.value);
                if (variant) addVariant(variant);
              }}
              className={fieldClass}
            >
              <option value="">-- Listeden ürün ekle --</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {lines.length === 0 && <p className="p-3 text-xs text-slate-500">Henüz ürün eklenmedi.</p>}
              {lines.map((l) => (
                <div key={l.variant.id} className="p-2.5 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">{l.variant.label}</span>
                  <button
                    type="button"
                    aria-label={`Kalemi sil: ${l.variant.sku}`}
                    onClick={() => setLines(lines.filter((x) => x.variant.id !== l.variant.id))}
                    className="text-rose-600 hover:text-rose-800 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </FormSection>
      )}

      {(step === 4 || step === 5) && (
        <FormSection title={step === 4 ? '4. Miktar ve Birim Maliyet' : '5. Vergi (KDV) ve İskonto'}>
          <div className="sm:col-span-2 space-y-3">
            {lines.length === 0 && <p className="text-xs text-slate-500">Önce 3. adımda ürün ekleyin.</p>}
            {lines.map((l) => (
              <div key={l.variant.id} className="p-3 bg-slate-50 border rounded-lg grid grid-cols-2 gap-2 text-xs">
                <div className="col-span-2 font-bold">{l.variant.label}</div>
                {step === 4 ? (
                  <>
                    {numberInput(l, 'quantity', 'Sipariş Miktarı')}
                    {moneyInput(l, 'unitCost', 'Birim Maliyet (₺)')}
                  </>
                ) : (
                  <>
                    {numberInput(l, 'vatRate', 'KDV Oranı (%)')}
                    {moneyInput(l, 'discount', 'Satır İskontosu (₺)')}
                  </>
                )}
              </div>
            ))}
          </div>
        </FormSection>
      )}

      {step === 6 && (
        <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
          <h4 className="font-bold text-sm text-slate-900 border-b pb-2">Sipariş Özeti</h4>
          <div><strong>Tedarikçi:</strong> {supplier?.company ?? 'Seçilmedi'}</div>
          <div><strong>Teslimat Deposu:</strong> {warehouse?.name ?? 'Seçilmedi'}</div>
          {lines.map((l) => {
            const cost = costOf(l);
            return (
              <div key={l.variant.id}>
                {l.variant.label}: {l.quantity} × {cost === null ? 'birim maliyet anlaşılmadı' : formatCurrency(cost)}
              </div>
            );
          })}
          <div className="pt-2 text-sm font-black text-slate-900 border-t">KDV Dahil Toplam: {formatCurrency(total)}</div>
        </div>
      )}

      <WizardFooter step={step} lastStep={6} onStep={goTo} onSubmit={submit} submitLabel="Siparişi Kaydet" submitting={submitting} />
    </div>
  );
}

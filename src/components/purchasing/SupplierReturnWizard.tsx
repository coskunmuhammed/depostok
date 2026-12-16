'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Stepper, FormSection, FormField, StepItem } from '@/components/ui/Tabs';
import { api } from '@/lib/client/api';
import { postJson, fetchVariantOptions, VariantOption } from './api';
import { WizardFooter, fieldClass, useWizardSteps } from './wizard';
import { FormError } from '@/components/ui/FormError';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';

interface Line {
  key: string;
  variantId: string;
  sourceLocationId: string;
  label: string;
  available: number;
  quantity: number;
  /** The cost box's text as typed; read with parseMoneyInput. */
  unitCost: string;
}

const STEPS: StepItem[] = [
  { id: 1, title: 'Tedarikçi & Depo' },
  { id: 2, title: 'Ürünler' },
  { id: 3, title: 'Özet' },
];

export function SupplierReturnWizard({ onCreated }: { onCreated: () => void }) {
  const { step, goTo, error, setError, setLoadError } = useWizardSteps();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [reason, setReason] = useState('');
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

  // One choice per variant and shelf that still holds stock in the chosen warehouse.
  const choices = variants.flatMap((v) =>
    v.stock
      .filter((s) => s.warehouseId === warehouseId && s.available > 0)
      .map((s) => ({
        key: `${v.id}:${s.locationId}`,
        variantId: v.id,
        sourceLocationId: s.locationId,
        label: `${v.label} — Raf ${s.locationCode}`,
        available: s.available,
        quantity: 1,
        unitCost: v.cost === null ? '' : String(v.cost),
      }))
  );

  const update = (key: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const supplier = suppliers.find((s) => s.id === supplierId);
  const warehouse = warehouses.find((w) => w.id === warehouseId);

  const submit = async () => {
    if (!supplierId || !warehouseId || !reason.trim() || lines.length === 0) {
      setError('Tedarikçi, depo, iade gerekçesi ve en az bir ürün gereklidir.');
      return;
    }
    const wrong = lines.find((l) => l.quantity < 1 || l.quantity > l.available);
    if (wrong) {
      setError(`İade miktarı 1 ile ${wrong.available} arasında olmalıdır: ${wrong.label}`);
      return;
    }
    const unreadable = lines.find((l) => parseMoneyInput(l.unitCost) === null);
    if (unreadable) {
      setError(`Birim maliyet anlaşılmadı: ${unreadable.label}. ${MONEY_INPUT_HINT}`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await postJson('/api/v1/supplier-returns', {
        supplierId,
        warehouseId,
        reason: reason.trim(),
        items: lines.map((l) => ({
          variantId: l.variantId,
          sourceLocationId: l.sourceLocationId,
          quantity: l.quantity,
          unitCostSnapshot: parseMoneyInput(l.unitCost),
        })),
      });
      onCreated();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Stepper steps={STEPS} currentStep={step} onStepClick={goTo} />
      <FormError message={error} />

      {step === 1 && (
        <FormSection title="1. Tedarikçi, Depo ve Gerekçe">
          <FormField label="Tedarikçi Firma" required>
            <select aria-label="Tedarikçi Firma" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={fieldClass}>
              <option value="">-- Tedarikçi seçiniz --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.company}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Çıkış Deposu" required>
            <select
              aria-label="Çıkış Deposu"
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setLines([]);
              }}
              className={fieldClass}
            >
              <option value="">-- Depo seçiniz --</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="İade Gerekçesi" required className="sm:col-span-2">
            <input type="text" aria-label="İade Gerekçesi" value={reason} onChange={(e) => setReason(e.target.value)} className={fieldClass} />
          </FormField>
        </FormSection>
      )}

      {step === 2 && (
        <FormSection title="2. İade Edilecek Ürünler">
          <div className="sm:col-span-2 space-y-3 text-xs">
            <select
              aria-label="Stoktan ürün ekle"
              value=""
              onChange={(e) => {
                const choice = choices.find((c) => c.key === e.target.value);
                if (choice && !lines.some((l) => l.key === choice.key)) setLines([...lines, choice]);
              }}
              className={fieldClass}
            >
              <option value="">-- Stoktan ürün ekle --</option>
              {choices.map((c) => (
                <option key={c.key} value={c.key}>{c.label} ({c.available} adet)</option>
              ))}
            </select>
            {!warehouseId && <p className="text-slate-500">Önce 1. adımda depo seçin.</p>}
            {warehouseId && choices.length === 0 && <p className="text-slate-500">Bu depoda iade edilebilecek stok yok.</p>}
            {lines.map((l) => (
              <div key={l.key} className="p-3 bg-slate-50 border rounded-lg space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="font-bold text-slate-900">{l.label}</span>
                  <button
                    type="button"
                    aria-label={`Kalemi sil: ${l.label}`}
                    onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                    className="text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10px] font-semibold">İade Miktarı (stok {l.available})</span>
                    <input
                      type="number"
                      min={1}
                      max={l.available}
                      aria-label={`İade Miktarı: ${l.label}`}
                      value={l.quantity}
                      onChange={(e) => update(l.key, { quantity: parseInt(e.target.value) || 0 })}
                      className={fieldClass}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold">Birim Maliyet (₺)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Birim Maliyet: ${l.label}`}
                      value={l.unitCost}
                      onChange={(e) => update(l.key, { unitCost: e.target.value })}
                      className={fieldClass}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </FormSection>
      )}

      {step === 3 && (
        <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
          <h4 className="font-bold text-sm text-slate-900 border-b pb-2">İade Özeti</h4>
          <div><strong>Tedarikçi:</strong> {supplier?.company ?? 'Seçilmedi'}</div>
          <div><strong>Çıkış Deposu:</strong> {warehouse?.name ?? 'Seçilmedi'}</div>
          <div><strong>Gerekçe:</strong> {reason || 'Girilmedi'}</div>
          {lines.map((l) => (
            <div key={l.key}>{l.label}: {l.quantity} adet</div>
          ))}
          <p className="text-slate-500">Stok, iade listesinde tamamlandığında düşer.</p>
        </div>
      )}

      <WizardFooter step={step} lastStep={3} onStep={goTo} onSubmit={submit} submitLabel="İade Taslağını Kaydet" submitting={submitting} />
    </div>
  );
}

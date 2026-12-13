'use client';

import React, { useState } from 'react';
import { api, newRequestKey } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { Modal } from '@/components/ui/Modal';
import { Stepper, StepItem, FormSection, FormField } from '@/components/ui/Tabs';
import { FormError } from '@/components/ui/FormError';

const STEPS: StepItem[] = [
  { id: 1, title: 'Kaynak Depo' },
  { id: 2, title: 'Hedef Depo' },
  { id: 3, title: 'Ürün Seçimi' },
  { id: 4, title: 'Miktar Kontrolü' },
  { id: 5, title: 'Raf Seçimi' },
  { id: 6, title: 'Özet & Onay' },
];

const INPUT = 'w-full border border-slate-300 rounded p-2 text-xs font-semibold';

interface Warehouse {
  id: string;
  name: string;
  type: string;
  locations: Array<{ id: string; code: string }>;
}

function movementType(source: Warehouse, target: Warehouse) {
  if (source.type !== 'STORE' && target.type === 'STORE') return 'DEPO_TO_MAGAZA';
  if (source.type === 'STORE' && target.type !== 'STORE') return 'MAGAZA_TO_DEPO';
  return 'INTER_LOCATION_TRANSFER';
}

export function TransferWizard({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const warehouses = useApi<Warehouse[]>('/api/v1/warehouses');
  const [step, setStep] = useState(1);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [targetLocationId, setTargetLocationId] = useState('');
  const [barcode, setBarcode] = useState('');
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [requestKey] = useState(() => newRequestKey('TRF'));
  const balances = useApi<any[]>(sourceId ? `/api/v1/stock/balances?warehouseId=${sourceId}` : null);

  const source = warehouses.data?.find((w) => w.id === sourceId);
  const target = warehouses.data?.find((w) => w.id === targetId);
  const available = (balances.data || []).filter(
    (b) => b.location.warehouseId === sourceId && b.quantity - b.reservedQty > 0
  );
  const selected = available.filter((b) => b.id in quantities);
  const label = (b: any) =>
    `${b.variant.product.name} (${b.variant.color} - ${b.variant.size}) · ${b.location.code}`;

  const add = (balance: any) => {
    setError('');
    setQuantities((q) => ({
      ...q,
      [balance.id]: String(Math.min(balance.quantity - balance.reservedQty, Number(q[balance.id] || 0) + 1)),
    }));
  };

  const scan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcode.trim();
    const match = available.find((b) => b.variant.barcodes.some((x: any) => x.code === code));
    if (!match) {
      setError(`'${code}' barkodu kaynak depodaki stokta bulunamadı.`);
      return;
    }
    add(match);
    setBarcode('');
  };

  const stepProblem = (at: number): string => {
    if (at === 1 && !sourceId) return 'Kaynak depoyu seçin.';
    if (at === 2 && !targetId) return 'Hedef depoyu seçin.';
    if (at === 3 && !selected.length) return 'En az bir ürün ekleyin.';
    if (at === 4) {
      const wrong = selected.find((b) => {
        const qty = Number(quantities[b.id]);
        return !Number.isInteger(qty) || qty < 1 || qty > b.quantity - b.reservedQty;
      });
      if (wrong) return `${label(wrong)} için 1 ile ${wrong.quantity - wrong.reservedQty} arasında miktar girin.`;
    }
    if (at === 5) {
      if (!targetLocationId) return 'Hedef rafı seçin.';
      if (selected.some((b) => b.locationId === targetLocationId)) return 'Kaynak raf ile hedef raf aynı olamaz.';
    }
    return '';
  };

  const next = () => {
    const problem = stepProblem(step);
    setError(problem);
    if (!problem) setStep(step + 1);
  };

  const submit = async () => {
    for (let at = 1; at <= 5; at++) {
      const problem = stepProblem(at);
      if (problem) {
        setStep(at);
        setError(problem);
        return;
      }
    }
    setIsSaving(true);
    setError('');
    try {
      await api('/api/v1/stock/movements', {
        method: 'POST',
        body: JSON.stringify({
          type: movementType(source!, target!),
          sourceWarehouseId: sourceId,
          targetWarehouseId: targetId,
          idempotencyKey: requestKey,
          items: selected.map((b) => ({
            variantId: b.variantId,
            sourceLocationId: b.locationId,
            targetLocationId,
            quantity: Number(quantities[b.id]),
          })),
        }),
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message);
      setIsSaving(false);
    }
  };

  const warehouseSelect = (value: string, onChange: (id: string) => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
      <option value="">Depo seçin</option>
      {warehouses.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
    </select>
  );

  return (
    <Modal isOpen onClose={onClose} maxWidth="xl" title="Transfer Oluşturma Sihirbazı">
      <div className="space-y-4">
        <Stepper steps={STEPS} currentStep={step} onStepClick={(s) => s < step && setStep(s)} />

        {step === 1 && (
          <FormSection title="1. Kaynak Depo Seçimi">
            <FormField label="Kaynak Depo" required className="sm:col-span-2">
              {warehouseSelect(sourceId, (id) => {
                setSourceId(id);
                setQuantities({});
              })}
            </FormField>
          </FormSection>
        )}

        {step === 2 && (
          <FormSection title="2. Hedef Depo Seçimi">
            <FormField label="Hedef Depo" required className="sm:col-span-2">
              {warehouseSelect(targetId, (id) => {
                setTargetId(id);
                setTargetLocationId('');
              })}
            </FormField>
          </FormSection>
        )}

        {step === 3 && (
          <FormSection title="3. Transfer Edilecek Ürünler">
            <form onSubmit={scan} className="sm:col-span-2">
              <input
                autoFocus
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Barkod okutun veya yazıp Enter'a basın"
                className={INPUT}
              />
            </form>
            {!balances.isLoading && available.length === 0 ? (
              <div className="sm:col-span-2 p-4 text-center text-xs text-slate-500">Kaynak depoda transfer edilebilir stok yok.</div>
            ) : (
              <ul className="sm:col-span-2 max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                {available.map((b) => (
                  <li key={b.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span>{label(b)} — mevcut {b.quantity - b.reservedQty}</span>
                    <button type="button" onClick={() => add(b)} className="border border-slate-300 rounded px-2 py-1 font-bold whitespace-nowrap">
                      {b.id in quantities ? `Eklendi (${quantities[b.id]})` : 'Ekle'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </FormSection>
        )}

        {step === 4 && (
          <FormSection title="4. Miktar Kontrolü">
            {selected.map((b) => (
              <label key={b.id} className="sm:col-span-2 flex items-center justify-between gap-2 text-xs">
                <span>{label(b)}</span>
                <input
                  type="number"
                  min={1}
                  max={b.quantity - b.reservedQty}
                  value={quantities[b.id]}
                  onChange={(e) => setQuantities({ ...quantities, [b.id]: e.target.value })}
                  className="w-20 border border-slate-300 rounded p-2 text-right font-bold"
                />
              </label>
            ))}
          </FormSection>
        )}

        {step === 5 && (
          <FormSection title="5. Hedef Raf Seçimi">
            <FormField label="Hedef Raf" required className="sm:col-span-2">
              <select value={targetLocationId} onChange={(e) => setTargetLocationId(e.target.value)} className={INPUT}>
                <option value="">Raf seçin</option>
                {target?.locations.map((l) => <option key={l.id} value={l.id}>{l.code}</option>)}
              </select>
            </FormField>
          </FormSection>
        )}

        {step === 6 && (
          <div className="p-4 bg-slate-50 border rounded-xl text-xs space-y-1">
            <h4 className="font-bold border-b pb-1">Transfer Özeti</h4>
            <div>{source?.name} → {target?.name} ({target?.locations.find((l) => l.id === targetLocationId)?.code})</div>
            {selected.map((b) => (
              <div key={b.id}>{label(b)} — {quantities[b.id]} Adet</div>
            ))}
          </div>
        )}

        <FormError message={error || warehouses.error || balances.error} />

        <div className="flex justify-between pt-4 border-t">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep(step - 1)}
            className="bg-white border text-slate-700 text-xs px-3 py-2 rounded disabled:opacity-40"
          >
            Geri
          </button>
          {step < 6 ? (
            <button type="button" onClick={next} className="bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded">
              İleri
            </button>
          ) : (
            <button type="button" disabled={isSaving} onClick={submit} className="bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded disabled:opacity-50">
              Transferi Başlat
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { Stepper, FormSection, FormField, StepItem } from '@/components/ui/Tabs';
import { BarcodeInput } from '@/components/ui/ProductAvatar';
import { api } from '@/lib/client/api';
import { postJson, fetchVariantOptions, VariantOption } from './api';
import { WizardFooter, fieldClass, useWizardSteps } from './wizard';
import { FormError } from '@/components/ui/FormError';
import { isQuarantineLocation, isSaleShelf } from '@/lib/location-kind';

interface Line {
  purchaseOrderItemId: string;
  variantId: string;
  label: string;
  unitCost: number;
  remaining: number;
  accepted: number;
  damaged: number;
  rejected: number;
}

const STEPS: StepItem[] = [
  { id: 1, title: 'Sipariş Seç' },
  { id: 2, title: 'İrsaliye Bilgisi' },
  { id: 3, title: 'Barkod Okut' },
  { id: 4, title: 'Kabul Ayrımı' },
  { id: 5, title: 'Raf & Karantina' },
  { id: 6, title: 'Önizleme' },
];

/** `onSaved` closes the wizard; a warning means the draft was kept but stock was not posted. */
export function GoodsReceiptWizard({ onSaved }: { onSaved: (warning?: string) => void }) {
  const { step, goTo, error, setError, setLoadError } = useWizardSteps();
  const [orders, setOrders] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [orderId, setOrderId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [barcode, setBarcode] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [locationId, setLocationId] = useState('');
  const [quarantineId, setQuarantineId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([api<any[]>('/api/v1/purchase-orders'), api<any[]>('/api/v1/warehouses'), fetchVariantOptions()])
      .then(([o, w, v]) => {
        setOrders(o.filter((po) => po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED'));
        setWarehouses(w);
        setVariants(v);
        setLoaded(true);
      })
      .catch((e) => setLoadError(e.message));
  }, [setLoadError]);

  useEffect(() => {
    setLocations([]);
    setLocationId('');
    setQuarantineId('');
    if (!warehouseId) return;
    setLoadError('');
    api<any[]>(`/api/location?warehouseId=${warehouseId}`)
      .then((rows) => {
        setLocations(rows);
        const quarantine = rows.filter(isQuarantineLocation);
        if (quarantine.length === 1) setQuarantineId(quarantine[0].id);
      })
      .catch((e) => setLoadError(e.message));
  }, [warehouseId, setLoadError]);

  const selectOrder = (id: string) => {
    const order = orders.find((o) => o.id === id);
    setOrderId(id);
    setWarehouseId(order?.warehouseId ?? '');
    setLines(
      (order?.items ?? [])
        .map((i: any) => ({
          purchaseOrderItemId: i.id,
          variantId: i.variantId,
          label: `${i.variant.product.name} (${i.variant.color} - ${i.variant.size}) · ${i.variant.variantSku}`,
          unitCost: Number(i.unitCost),
          remaining: i.orderedQuantity - i.receivedQuantity,
          accepted: 0,
          damaged: 0,
          rejected: 0,
        }))
        .filter((l: Line) => l.remaining > 0)
    );
  };

  const update = (id: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.purchaseOrderItemId === id ? { ...l, ...patch } : l)));

  const scan = (code: string) => {
    const variant = variants.find((v) => v.barcodes.includes(code.trim()) || v.sku === code.trim());
    const line = lines.find((l) => l.variantId === variant?.id);
    if (line) {
      setError('');
      update(line.purchaseOrderItemId, { accepted: line.accepted + 1 });
    } else {
      setError(`'${code}' bu siparişteki bir ürünle eşleşmiyor.`);
    }
    setBarcode('');
  };

  const sum = (key: 'accepted' | 'damaged' | 'rejected') => lines.reduce((total, l) => total + l[key], 0);
  const order = orders.find((o) => o.id === orderId);

  const submit = async () => {
    const delivered = lines.filter((l) => l.accepted + l.damaged + l.rejected > 0);
    if (!orderId || !warehouseId || !deliveryNote.trim() || delivered.length === 0) {
      setError('Sipariş, depo, irsaliye numarası ve en az bir teslim edilen adet gereklidir.');
      return;
    }
    if (!locationId) {
      setError('Sağlam ürünlerin yerleştirileceği rafı seçin.');
      return;
    }
    if (sum('damaged') > 0 && !quarantineId) {
      setError('Hasarlı ürünler için karantina lokasyonu seçin.');
      return;
    }
    setSubmitting(true);
    setError('');
    let draftId = '';
    try {
      const draft = await postJson('/api/v1/goods-receipts', {
        supplierId: order.supplierId,
        purchaseOrderId: orderId,
        warehouseId,
        deliveryNoteNumber: deliveryNote.trim(),
        items: delivered.map((l) => ({
          variantId: l.variantId,
          purchaseOrderItemId: l.purchaseOrderItemId,
          targetLocationId: locationId,
          deliveredQuantity: l.accepted + l.damaged + l.rejected,
          acceptedQuantity: l.accepted,
          damagedAcceptedQuantity: l.damaged,
          rejectedQuantity: l.rejected,
          unitCostSnapshot: l.unitCost,
        })),
      });
      draftId = draft.id;
      await postJson(
        `/api/v1/goods-receipts/${draftId}/complete`,
        { quarantineLocationId: quarantineId || undefined },
        { 'x-idempotency-key': `UI-GRN-${draftId}` }
      );
      onSaved();
    } catch (e: any) {
      // The draft already holds this delivery note number, so a second submit would be refused.
      if (draftId) onSaved(`İrsaliye taslak olarak kaydedildi ama stoklara aktarılamadı: ${e.message}`);
      else setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quantityInput = (line: Line, key: 'accepted' | 'damaged' | 'rejected', label: string) => (
    <label className="block">
      <span className="text-[10px] font-semibold">{label}</span>
      <input
        type="number"
        min={0}
        aria-label={`${label}: ${line.label}`}
        value={line[key]}
        onChange={(e) => update(line.purchaseOrderItemId, { [key]: Math.max(0, parseInt(e.target.value) || 0) })}
        className={fieldClass}
      />
    </label>
  );

  // Damaged units go only to a quarantine shelf, so they never become sellable stock; sound units never go there.
  const saleShelves = locations.filter(isSaleShelf);
  const quarantineShelves = locations.filter(isQuarantineLocation);

  const locationSelect = (label: string, shelves: any[], value: string, onChange: (v: string) => void) => (
    <FormField label={label} className="sm:col-span-2">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={fieldClass}>
        <option value="">-- Raf seçiniz --</option>
        {shelves.map((l) => (
          <option key={l.id} value={l.id}>{l.code}</option>
        ))}
      </select>
    </FormField>
  );

  return (
    <div className="space-y-4">
      <Stepper steps={STEPS} currentStep={step} onStepClick={goTo} />
      <FormError message={error} />

      {step === 1 && (
        <FormSection title="1. İlgili Satın Alma Siparişi">
          <FormField label="Satın Alma Siparişi" required className="sm:col-span-2">
            <select aria-label="Satın Alma Siparişi" value={orderId} onChange={(e) => selectOrder(e.target.value)} className={fieldClass}>
              <option value="">-- Sipariş seçiniz --</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber} — {o.supplier.company}</option>
              ))}
            </select>
          </FormField>
          {loaded && orders.length === 0 && (
            <p className="sm:col-span-2 text-xs text-slate-500">Mal kabul bekleyen onaylı sipariş yok.</p>
          )}
          {order && !order.warehouseId && (
            <FormField label="Teslim Alan Depo" required className="sm:col-span-2">
              <select aria-label="Teslim Alan Depo" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={fieldClass}>
                <option value="">-- Depo seçiniz --</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </FormField>
          )}
        </FormSection>
      )}

      {step === 2 && (
        <FormSection title="2. İrsaliye Bilgileri">
          <FormField label="Tedarikçi İrsaliye Numarası" required className="sm:col-span-2">
            <input
              type="text"
              aria-label="Tedarikçi İrsaliye Numarası"
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
              className={fieldClass}
            />
          </FormField>
        </FormSection>
      )}

      {step === 3 && (
        <FormSection title="3. Barkod Okutma ve Miktar Doğrulama">
          <div className="sm:col-span-2 space-y-3 text-xs">
            <BarcodeInput value={barcode} onChange={setBarcode} onScan={scan} placeholder="Ürün ambalajındaki barkodu okutun..." />
            <button
              type="button"
              onClick={() => setLines(lines.map((l) => ({ ...l, accepted: Math.max(0, l.remaining - l.damaged - l.rejected) })))}
              className="border border-slate-300 rounded-lg px-3 py-1.5 font-semibold"
            >
              Sipariş kalanının tümünü kabul et
            </button>
            {lines.map((l) => (
              <div key={l.purchaseOrderItemId} className="flex justify-between gap-3">
                <span>{l.label}</span>
                <span className="font-bold whitespace-nowrap">{l.accepted} / {l.remaining}</span>
              </div>
            ))}
          </div>
        </FormSection>
      )}

      {step === 4 && (
        <FormSection title="4. Sağlam / Hasarlı / Reddedilen Ayrımı">
          <div className="sm:col-span-2 space-y-3 text-xs">
            {lines.length === 0 && <p className="text-slate-500">Önce 1. adımda sipariş seçin.</p>}
            {lines.map((l) => (
              <div key={l.purchaseOrderItemId} className="p-3 bg-slate-50 border rounded-lg space-y-2">
                <div className="font-bold text-slate-900">{l.label}</div>
                <div className="text-slate-500">Sipariş kalanı: {l.remaining}</div>
                <div className="grid grid-cols-3 gap-2">
                  {quantityInput(l, 'accepted', 'Sağlam Kabul')}
                  {quantityInput(l, 'damaged', 'Hasarlı Kabul')}
                  {quantityInput(l, 'rejected', 'Reddedilen')}
                </div>
              </div>
            ))}
          </div>
        </FormSection>
      )}

      {step === 5 && (
        <FormSection title="5. Hedef Raf ve Karantina Seçimi">
          {locationSelect('Sağlam Ürün Yerleştirilecek Raf', saleShelves, locationId, setLocationId)}
          {locationSelect('Hasarlı Ürün Karantina Lokasyonu', quarantineShelves, quarantineId, setQuarantineId)}
          {warehouseId && locations.length === 0 && (
            <p className="sm:col-span-2 text-xs text-slate-500">Bu depoda tanımlı raf yok.</p>
          )}
          {warehouseId && locations.length > 0 && quarantineShelves.length === 0 && sum('damaged') > 0 && (
            <p className="sm:col-span-2 text-xs font-semibold text-amber-800">
              Bu depoda karantina rafı yok. Hasarlı ürünü almak için Ayarlar &gt; Şube, Depo ve Kasa &gt; Raflar bölümünden
              türü «Karantina (satılamaz)» olan bir raf ekleyin.
            </p>
          )}
        </FormSection>
      )}

      {step === 6 && (
        <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
          <h4 className="font-bold text-sm text-slate-900 border-b pb-2">Mal Kabul İrsaliye Özeti</h4>
          <div><strong>İrsaliye No:</strong> {deliveryNote || 'Girilmedi'}</div>
          <div><strong>Satın Alma Siparişi:</strong> {order?.orderNumber ?? 'Seçilmedi'}</div>
          <div><strong>Sağlam Kabul:</strong> {sum('accepted')} Adet</div>
          <div><strong>Hasarlı (Karantina):</strong> {sum('damaged')} Adet</div>
          <div><strong>Reddedilen:</strong> {sum('rejected')} Adet</div>
        </div>
      )}

      <WizardFooter step={step} lastStep={6} onStep={goTo} onSubmit={submit} submitLabel="Kesinleştir ve Stoklara Aktar" submitting={submitting} />
    </div>
  );
}

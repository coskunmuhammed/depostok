'use client';

import React, { useEffect, useState } from 'react';
import { Stepper, FormSection, FormField, StepItem } from '@/components/ui/Tabs';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { api } from '@/lib/client/api';
import { postJson, lineTotal, discountShare } from './api';
import { WizardFooter, fieldClass, useWizardSteps } from './wizard';
import { FormError } from '@/components/ui/FormError';

interface Line {
  goodsReceiptItemId: string;
  purchaseOrderItemId?: string;
  variantId: string;
  label: string;
  quantity: number;
  unitPrice: number;
  vatRate: number;
  discount: number;
}

const STEPS: StepItem[] = [
  { id: 1, title: 'Mal Kabul' },
  { id: 2, title: 'Fatura Bilgisi' },
  { id: 3, title: 'Kalemler' },
  { id: 4, title: 'Özet' },
];

const today = () => new Date().toLocaleDateString('en-CA');

/** `onSaved` closes the wizard; a warning means the invoice was saved but not matched. */
export function InvoiceWizard({ onSaved }: { onSaved: (warning?: string) => void }) {
  const { step, goTo, error, setError, setLoadError } = useWizardSteps();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [receiptId, setReceiptId] = useState('');
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(today);
  const [lines, setLines] = useState<Line[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([api<any[]>('/api/v1/goods-receipts?status=COMPLETED'), api<any[]>('/api/v1/purchase-orders')])
      .then(([r, o]) => {
        setReceipts(r);
        setOrders(o);
        setLoaded(true);
      })
      .catch((e) => setLoadError(e.message));
  }, [setLoadError]);

  const receipt = receipts.find((r) => r.id === receiptId);

  const selectReceipt = (id: string) => {
    setReceiptId(id);
    const selected = receipts.find((r) => r.id === id);
    const orderItems: any[] = orders.find((o) => o.id === selected?.purchaseOrderId)?.items ?? [];
    setLines(
      (selected?.items ?? [])
        .map((i: any) => {
          const orderItem = orderItems.find((o) => o.id === i.purchaseOrderItemId);
          const quantity = i.acceptedQuantity + i.damagedAcceptedQuantity;
          return {
            goodsReceiptItemId: i.id,
            purchaseOrderItemId: i.purchaseOrderItemId ?? undefined,
            variantId: i.variantId,
            label: `${i.variant.product.name} (${i.variant.color} - ${i.variant.size}) · ${i.variant.variantSku}`,
            quantity,
            unitPrice: Number(i.unitCostSnapshot),
            vatRate: Number(orderItem?.vatRate ?? i.variant.product.vatRate),
            discount: orderItem ? discountShare(Number(orderItem.discountAmount), orderItem.orderedQuantity, quantity) : 0,
          };
        })
        .filter((l: Line) => l.quantity > 0)
    );
  };

  const update = (id: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.goodsReceiptItemId === id ? { ...l, ...patch } : l)));

  const total = lines.reduce((sum, l) => sum + lineTotal(l.quantity, l.unitPrice, l.vatRate, l.discount), 0);

  const submit = async () => {
    if (!receipt || !number.trim() || !date || lines.length === 0) {
      setError('Mal kabul, fatura numarası, fatura tarihi ve en az bir kalem gereklidir.');
      return;
    }
    if (lines.some((l) => l.quantity < 1)) {
      setError('Fatura miktarı en az 1 olmalıdır.');
      return;
    }
    setSubmitting(true);
    setError('');
    let invoiceId = '';
    try {
      const invoice = await postJson('/api/v1/invoices', {
        supplierInvoiceNumber: number.trim(),
        supplierId: receipt.supplierId,
        purchaseOrderId: receipt.purchaseOrderId ?? undefined,
        goodsReceiptId: receipt.id,
        invoiceDate: date,
        items: lines.map((l) => ({
          goodsReceiptItemId: l.goodsReceiptItemId,
          purchaseOrderItemId: l.purchaseOrderItemId,
          variantId: l.variantId,
          invoicedQuantity: l.quantity,
          unitPrice: l.unitPrice,
          discountAmount: l.discount,
          vatRate: l.vatRate,
        })),
      });
      invoiceId = invoice.id;
      await postJson(`/api/v1/invoices/${invoiceId}/match`);
      onSaved();
    } catch (e: any) {
      if (invoiceId) onSaved(`Fatura kaydedildi ama eşleştirilemedi: ${e.message}`);
      else setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Stepper steps={STEPS} currentStep={step} onStepClick={goTo} />
      <FormError message={error} />

      {step === 1 && (
        <FormSection title="1. Faturalanan Mal Kabul">
          <FormField label="Tamamlanmış Mal Kabul" required className="sm:col-span-2">
            <select aria-label="Tamamlanmış Mal Kabul" value={receiptId} onChange={(e) => selectReceipt(e.target.value)} className={fieldClass}>
              <option value="">-- Mal kabul seçiniz --</option>
              {receipts.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.receiptNumber} — {r.supplier.company} — İrsaliye {r.deliveryNoteNumber} ({formatDate(r.createdAt)})
                </option>
              ))}
            </select>
          </FormField>
          {loaded && receipts.length === 0 && (
            <p className="sm:col-span-2 text-xs text-slate-500">Faturalanacak tamamlanmış mal kabul yok.</p>
          )}
        </FormSection>
      )}

      {step === 2 && (
        <FormSection title="2. Fatura Bilgileri">
          <FormField label="Fatura Numarası" required>
            <input type="text" aria-label="Fatura Numarası" value={number} onChange={(e) => setNumber(e.target.value)} className={fieldClass} />
          </FormField>
          <FormField label="Fatura Tarihi" required>
            <input type="date" aria-label="Fatura Tarihi" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
          </FormField>
        </FormSection>
      )}

      {step === 3 && (
        <FormSection title="3. Fatura Kalemleri">
          <div className="sm:col-span-2 space-y-3 text-xs">
            {lines.length === 0 && <p className="text-slate-500">Önce 1. adımda mal kabul seçin.</p>}
            {lines.map((l) => (
              <div key={l.goodsReceiptItemId} className="p-3 bg-slate-50 border rounded-lg space-y-2">
                <div className="font-bold text-slate-900">{l.label}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([
                    ['quantity', 'Fatura Miktarı'],
                    ['unitPrice', 'Birim Fiyat (₺)'],
                    ['discount', 'Satır İskontosu (₺)'],
                    ['vatRate', 'KDV Oranı (%)'],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="block">
                      <span className="text-[10px] font-semibold">{label}</span>
                      <input
                        type="number"
                        min={0}
                        step={key === 'quantity' ? 1 : 0.01}
                        aria-label={`${label}: ${l.label}`}
                        value={l[key]}
                        onChange={(e) =>
                          update(l.goodsReceiptItemId, {
                            [key]: key === 'quantity' ? parseInt(e.target.value) || 0 : parseFloat(e.target.value) || 0,
                          })
                        }
                        className={fieldClass}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </FormSection>
      )}

      {step === 4 && (
        <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
          <h4 className="font-bold text-sm text-slate-900 border-b pb-2">Fatura Özeti</h4>
          <div><strong>Tedarikçi:</strong> {receipt?.supplier.company ?? 'Seçilmedi'}</div>
          <div><strong>Mal Kabul:</strong> {receipt?.receiptNumber ?? 'Seçilmedi'}</div>
          <div><strong>Fatura No:</strong> {number || 'Girilmedi'}</div>
          <div><strong>Kalem Sayısı:</strong> {lines.length}</div>
          <div className="pt-2 text-sm font-black text-slate-900 border-t">KDV Dahil Toplam: {formatCurrency(total)}</div>
        </div>
      )}

      <WizardFooter step={step} lastStep={4} onStep={goTo} onSubmit={submit} submitLabel="Kaydet ve Eşleştir" submitting={submitting} />
    </div>
  );
}

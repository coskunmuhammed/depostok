'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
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

type LineNumber = 'quantity' | 'unitPrice' | 'discount' | 'vatRate';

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
                  <LineField line={l} field="quantity" label="Fatura Miktarı" onChange={(patch) => update(l.goodsReceiptItemId, patch)} />
                  <LineField line={l} field="unitPrice" label="Birim Fiyat (₺)" onChange={(patch) => update(l.goodsReceiptItemId, patch)} />
                  <LineField line={l} field="vatRate" label="KDV Oranı (%)" onChange={(patch) => update(l.goodsReceiptItemId, patch)} />
                  <LineDiscount line={l} onChange={(patch) => update(l.goodsReceiptItemId, patch)} />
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

function LineField({
  line,
  field,
  label,
  onChange,
  ref,
}: {
  line: Line;
  field: LineNumber;
  label: string;
  onChange: (patch: Partial<Line>) => void;
  ref?: React.Ref<HTMLInputElement>;
}) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold">{label}</span>
      <input
        ref={ref}
        type="number"
        min={0}
        step={field === 'quantity' ? 1 : 0.01}
        aria-label={`${label}: ${line.label}`}
        value={line[field]}
        onChange={(e) => onChange({ [field]: field === 'quantity' ? parseInt(e.target.value) || 0 : parseFloat(e.target.value) || 0 })}
        className={fieldClass}
      />
    </label>
  );
}

// A line that arrives with a discount, such as one brought from the order, shows its field from the start, so that
// discount is never out of sight; any other line keeps the field behind a button until it is pressed.
function LineDiscount({ line, onChange }: { line: Line; onChange: (patch: Partial<Line>) => void }) {
  const [shownOnArrival] = useState(line.discount !== 0);
  const [open, setOpen] = useState(shownOnArrival);
  const input = useRef<HTMLInputElement>(null);

  // The pressed button is gone, so focus moves into the field it opened, with its 0 selected so typing replaces it.
  useEffect(() => {
    if (!open || shownOnArrival) return;
    input.current?.focus();
    input.current?.select();
  }, [open, shownOnArrival]);

  if (!open) {
    return (
      <div className="flex items-end">
        <button
          type="button"
          aria-label={`İskonto ekle: ${line.label}`}
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-center gap-1 border border-dashed border-slate-300 rounded-lg p-2 text-xs font-semibold text-slate-600 bg-white hover:border-slate-400 hover:text-slate-900"
        >
          <Plus className="w-3.5 h-3.5" />
          İskonto ekle
        </button>
      </div>
    );
  }
  return <LineField ref={input} line={line} field="discount" label="Satır İskontosu (₺)" onChange={onChange} />;
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Stepper, FormSection, FormField, StepItem } from '@/components/ui/Tabs';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { api } from '@/lib/client/api';
import { postJson, lineTotal, discountShare } from './api';
import { WizardFooter, fieldClass, useWizardSteps } from './wizard';
import type { InvoiceDetail } from './InvoiceDifferences';
import { INVOICE_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { FormError } from '@/components/ui/FormError';
import { parseMoneyInput, MONEY_INPUT_HINT, UNIT_PRICE_DECIMALS } from '@/lib/utils/currency-parser';

interface Line {
  /** The receipt item a new invoice bills, or the invoice item being corrected. */
  key: string;
  goodsReceiptItemId: string;
  purchaseOrderItemId?: string;
  variantId: string;
  label: string;
  quantity: number;
  /** The money boxes' text as typed; read with parseMoneyInput. */
  unitPrice: string;
  vatRate: number;
  discount: string;
}

type LineFieldKey = 'quantity' | 'unitPrice' | 'discount' | 'vatRate';

/** An empty discount box is no discount; an empty price box is not a price. */
const priceOf = (line: Line) => parseMoneyInput(line.unitPrice, UNIT_PRICE_DECIMALS);
const discountOf = (line: Line) => (line.discount.trim() === '' ? 0 : parseMoneyInput(line.discount));

const STEPS: StepItem[] = [
  { id: 1, title: 'Mal Kabul' },
  { id: 2, title: 'Fatura Bilgisi' },
  { id: 3, title: 'Kalemler' },
  { id: 4, title: 'Özet' },
];

const today = () => new Date().toLocaleDateString('en-CA');

/** A recorded invoice's lines, as the correction wizard starts them. */
function recordedLines(invoice: InvoiceDetail): Line[] {
  return invoice.items.map((i) => ({
    key: i.id,
    goodsReceiptItemId: '',
    variantId: i.variantId,
    label: `${i.variant.product.name} (${i.variant.color} - ${i.variant.size}) · ${i.variant.variantSku}`,
    quantity: i.invoicedQuantity,
    unitPrice: String(Number(i.unitPrice)),
    vatRate: Number(i.vatRate),
    discount: String(Number(i.discountAmount)),
  }));
}

/**
 * Records a new invoice, or corrects `invoice`. `onSaved` closes the wizard; a warning means a new invoice
 * was saved but not matched.
 */
export function InvoiceWizard({ invoice: edited, onSaved }: { invoice?: InvoiceDetail; onSaved: (warning?: string) => void }) {
  const { step, goTo, error, setError, setLoadError } = useWizardSteps();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [receiptId, setReceiptId] = useState('');
  const [invoices, setInvoices] = useState<InvoiceDetail[]>([]);
  const [number, setNumber] = useState(edited?.supplierInvoiceNumber ?? '');
  const [date, setDate] = useState(() => edited?.invoiceDate.slice(0, 10) ?? today());
  const [lines, setLines] = useState<Line[]>(() => (edited ? recordedLines(edited) : []));
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // A correction keeps its supplier and goods receipt, so it has nothing to choose from.
  const correction = !!edited;
  useEffect(() => {
    if (correction) return;
    Promise.all([
      api<any[]>('/api/v1/goods-receipts?status=COMPLETED'),
      api<any[]>('/api/v1/purchase-orders'),
      api<InvoiceDetail[]>('/api/v1/invoices'),
    ])
      .then(([r, o, i]) => {
        setReceipts(r);
        setOrders(o);
        setInvoices(i);
        setLoaded(true);
      })
      .catch((e) => setLoadError(e.message));
  }, [setLoadError, correction]);

  const receipt = receipts.find((r) => r.id === receiptId);
  const supplierName = edited ? edited.supplier?.company : receipt?.supplier.company;
  const receiptNumber = edited ? edited.goodsReceipt?.receiptNumber : receipt?.receiptNumber;

  // What this receipt has already been billed with. The list is newest first.
  const billed = receiptId ? invoices.filter((i) => i.goodsReceiptId === receiptId) : [];
  const closed = (status: string) => status === 'REJECTED' || status === 'CANCELLED';
  const live = billed.filter((i) => !closed(i.status));
  const replaced = billed.find((i) => closed(i.status) && !i.replacedBy?.some((r) => !closed(r.status)));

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
            key: i.id,
            goodsReceiptItemId: i.id,
            purchaseOrderItemId: i.purchaseOrderItemId ?? undefined,
            variantId: i.variantId,
            label: `${i.variant.product.name} (${i.variant.color} - ${i.variant.size}) · ${i.variant.variantSku}`,
            quantity,
            unitPrice: String(Number(i.unitCostSnapshot)),
            vatRate: Number(orderItem?.vatRate ?? i.variant.product.vatRate),
            discount: String(orderItem ? discountShare(Number(orderItem.discountAmount), orderItem.orderedQuantity, quantity) : 0),
          };
        })
        .filter((l: Line) => l.quantity > 0)
    );
  };

  const update = (id: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === id ? { ...l, ...patch } : l)));

  const total = lines.reduce((sum, l) => sum + lineTotal(l.quantity, priceOf(l) ?? 0, l.vatRate, discountOf(l) ?? 0), 0);

  const submit = async () => {
    if ((!edited && !receipt) || !number.trim() || !date || lines.length === 0) {
      setError('Mal kabul, fatura numarası, fatura tarihi ve en az bir kalem gereklidir.');
      return;
    }
    if (lines.some((l) => l.quantity < 1)) {
      setError('Fatura miktarı en az 1 olmalıdır.');
      return;
    }
    const unreadable = lines.find((l) => priceOf(l) === null || discountOf(l) === null);
    if (unreadable) {
      const field = priceOf(unreadable) === null ? 'Birim fiyat' : 'Satır iskontosu';
      setError(`${field} anlaşılmadı: ${unreadable.label}. ${MONEY_INPUT_HINT}`);
      return;
    }
    setSubmitting(true);
    setError('');
    let invoiceId = '';
    try {
      if (edited) {
        await api(`/api/v1/invoices/${edited.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            supplierInvoiceNumber: number.trim(),
            invoiceDate: date,
            items: lines.map((l) => ({
              id: l.key,
              invoicedQuantity: l.quantity,
              unitPrice: priceOf(l),
              discountAmount: discountOf(l),
              vatRate: l.vatRate,
            })),
          }),
        });
        onSaved();
        return;
      }
      const invoice = await postJson('/api/v1/invoices', {
        supplierInvoiceNumber: number.trim(),
        supplierId: receipt.supplierId,
        purchaseOrderId: receipt.purchaseOrderId ?? undefined,
        goodsReceiptId: receipt.id,
        replacesInvoiceId: replaced?.id,
        invoiceDate: date,
        items: lines.map((l) => ({
          goodsReceiptItemId: l.goodsReceiptItemId,
          purchaseOrderItemId: l.purchaseOrderItemId,
          variantId: l.variantId,
          invoicedQuantity: l.quantity,
          unitPrice: priceOf(l),
          discountAmount: discountOf(l),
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

      {step === 1 && edited && (
        <FormSection title="1. Faturalanan Mal Kabul">
          <p className="sm:col-span-2 text-xs text-slate-700">
            <span className="font-mono font-semibold">{receiptNumber ?? 'Mal kabulsüz'}</span> · {supplierName}
          </p>
          <p className="sm:col-span-2 text-xs text-slate-500">
            Tedarikçi ve mal kabul düzeltilemez; yanlışsa faturayı iptal edip yeniden girin.
          </p>
        </FormSection>
      )}

      {step === 1 && !edited && (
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
          {live.length > 0 && (
            <p role="status" className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Bu mal kabulün zaten bir faturası var:{' '}
              {live.map((i) => `${i.supplierInvoiceNumber} (${labelFor(INVOICE_STATUS_LABELS, i.status)})`).join(', ')}.
              Aynı malı ikinci kez faturalamadığınızdan emin olun.
            </p>
          )}
          {replaced && (
            <p role="status" className="sm:col-span-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800">
              Bu mal kabulün {replaced.status === 'REJECTED' ? 'reddedilmiş' : 'iptal edilmiş'} bir faturası var:{' '}
              <span className="font-mono font-semibold">{replaced.supplierInvoiceNumber}</span>. Yeni fatura onun yerine geçer.
            </p>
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
              <div key={l.key} className="p-3 bg-slate-50 border rounded-lg space-y-2">
                <div className="font-bold text-slate-900">{l.label}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <LineField line={l} field="quantity" label="Fatura Miktarı" onChange={(patch) => update(l.key, patch)} />
                  <LineField line={l} field="unitPrice" label="Birim Fiyat (₺)" onChange={(patch) => update(l.key, patch)} />
                  <LineField line={l} field="vatRate" label="KDV Oranı (%)" onChange={(patch) => update(l.key, patch)} />
                  <LineDiscount line={l} onChange={(patch) => update(l.key, patch)} />
                </div>
              </div>
            ))}
          </div>
        </FormSection>
      )}

      {step === 4 && (
        <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
          <h4 className="font-bold text-sm text-slate-900 border-b pb-2">Fatura Özeti</h4>
          <div><strong>Tedarikçi:</strong> {supplierName ?? 'Seçilmedi'}</div>
          <div><strong>Mal Kabul:</strong> {receiptNumber ?? 'Seçilmedi'}</div>
          <div><strong>Fatura No:</strong> {number || 'Girilmedi'}</div>
          <div><strong>Kalem Sayısı:</strong> {lines.length}</div>
          {replaced && <div><strong>Yerine Geçtiği Fatura:</strong> {replaced.supplierInvoiceNumber}</div>}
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
  field: LineFieldKey;
  label: string;
  onChange: (patch: Partial<Line>) => void;
  ref?: React.Ref<HTMLInputElement>;
}) {
  const money = field === 'unitPrice' || field === 'discount';
  return (
    <label className="block">
      <span className="text-[10px] font-semibold">{label}</span>
      <input
        ref={ref}
        {...(money ? { type: 'text', inputMode: 'decimal' as const } : { type: 'number', min: 0, step: field === 'quantity' ? 1 : 0.01 })}
        aria-label={`${label}: ${line.label}`}
        value={line[field]}
        onChange={(e) =>
          onChange({
            [field]: money ? e.target.value : field === 'quantity' ? parseInt(e.target.value) || 0 : parseFloat(e.target.value) || 0,
          })
        }
        className={fieldClass}
      />
    </label>
  );
}

// A line that arrives with a discount, such as one brought from the order, shows its field from the start, so that
// discount is never out of sight; any other line keeps the field behind a button until it is pressed.
function LineDiscount({ line, onChange }: { line: Line; onChange: (patch: Partial<Line>) => void }) {
  const [shownOnArrival] = useState(discountOf(line) !== 0);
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

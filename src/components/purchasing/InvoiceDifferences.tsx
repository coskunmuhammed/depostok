'use client';

import React from 'react';
import { clsx } from 'clsx';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatCurrency, formatNumber } from '@/lib/formatters';
import { INVOICE_STATUS_LABELS, labelFor } from '@/lib/status-labels';

type Amount = number | string;

interface InvoiceLine {
  id: string;
  variantId: string;
  invoicedQuantity: number;
  unitPrice: Amount;
  discountAmount: Amount;
  vatRate: Amount;
  lineTotal: Amount;
  variant: { size: string; color: string; variantSku: string; product: { name: string } };
}

// One line of MatchResultSnapshot.details. The optional fields are missing from records matched before they
// were written.
interface LineMatch {
  invoiceItemId?: string;
  variantId: string;
  qtyDiff: number;
  expectedQty: number;
  priceDiff: number;
  expectedPrice: number;
  expectedDiscount?: number;
  agreedDiscount?: number;
  netPriceDiff?: number;
  expectedVatRate?: number;
  vatDiff?: number;
  expectedLineTotal?: number;
  lineTotalDiff?: number;
}

/** An invoice as GET /api/v1/invoices returns it. */
export interface InvoiceDetail {
  id: string;
  status: string;
  supplierInvoiceNumber: string;
  supplierId: string;
  invoiceDate: string;
  goodsReceiptId?: string | null;
  replaces?: { supplierInvoiceNumber: string } | null;
  replacedBy?: { id: string; supplierInvoiceNumber: string; status: string }[];
  createdBy?: { name: string } | null;
  decidedBy?: { name: string } | null;
  decidedAt?: string | null;
  decisionReason?: string | null;
  supplier?: { company: string } | null;
  purchaseOrder?: { orderNumber: string } | null;
  goodsReceipt?: { receiptNumber: string } | null;
  items: InvoiceLine[];
  snapshot?: {
    status: string;
    matchedAt: string;
    totalDifference: Amount;
    vatDifference: Amount;
    details: LineMatch[] | null;
    policySnapshot: { quantityTolerance?: number; unitPriceTolerance?: number; vatAmountTolerance?: number } | null;
  } | null;
}

const money = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = (value: Amount) => money.format(Number(value));
const rate = (value: Amount) => `%${formatNumber(value)}`;
const difference = (value: Amount) => `${Number(value) > 0 ? '+' : ''}${formatCurrency(value)}`;

// Both sides are money or rates with two decimals, so anything under half a cent is the same value.
const differs = (a: Amount, b: Amount) => Math.abs(Number(a) - Number(b)) >= 0.005;

/** Each invoice line beside its match record, in the record's order, then any line the record does not name. */
function pairLines(items: InvoiceLine[], details: LineMatch[]) {
  const unused = new Set(items);
  const take = (line?: InvoiceLine) => {
    if (line) unused.delete(line);
    return line;
  };
  const pairs: Array<{ line: InvoiceLine; match?: LineMatch }> = [];
  for (const match of details) {
    const line = match.invoiceItemId
      ? take(items.find((item) => item.id === match.invoiceItemId))
      : take([...unused].find((item) => item.variantId === match.variantId));
    if (line) pairs.push({ line, match });
  }
  return [...pairs, ...[...unused].map((line) => ({ line, match: undefined }))];
}

// Which kinds of difference a line carries. Quantity and the VAT amount are judged with the match's tolerances;
// price with its unit price tolerance, or by any net price difference at all; the VAT rate with no tolerance.
function differenceKinds(
  line: InvoiceLine,
  match: LineMatch,
  tolerance: NonNullable<InvoiceDetail['snapshot']>['policySnapshot']
) {
  const quantity = Math.abs(match.qtyDiff) > (tolerance?.quantityTolerance ?? 0);
  const vat =
    (match.expectedVatRate !== undefined && differs(line.vatRate, match.expectedVatRate)) ||
    Math.abs(match.vatDiff ?? 0) > (tolerance?.vatAmountTolerance ?? 0);
  // netPriceDiff is the line's share of what the match adds up over the whole invoice, so a unit price
  // difference inside its own tolerance still shows on the line once the quantity makes it an amount.
  let price = Math.abs(match.priceDiff) > (tolerance?.unitPriceTolerance ?? 0);
  if (match.netPriceDiff !== undefined) {
    price ||= differs(match.netPriceDiff, 0);
  } else if (!quantity && !vat) {
    // Older records keep no net price difference; a total that differs with quantity and VAT in order is a price one.
    price ||= differs(match.lineTotalDiff ?? 0, 0);
  }
  return [
    quantity && 'QUANTITY_MISMATCH',
    price && 'PRICE_MISMATCH',
    vat && 'TAX_MISMATCH',
  ].filter((kind): kind is string => Boolean(kind));
}

interface CellProps {
  invoiced: string;
  expected?: string;
  note?: string;
  marked: boolean;
}

function Cell({ invoiced, expected, note, marked }: CellProps) {
  return (
    <td data-differs={marked || undefined} className={clsx('px-2 py-2 text-right whitespace-nowrap', marked && 'bg-rose-50')}>
      <div className={clsx(marked ? 'font-bold text-rose-700' : 'text-slate-900')}>{invoiced}</div>
      <div className="text-[11px] text-slate-500">{expected ?? '—'}</div>
      {note && <div className="text-[11px] font-semibold text-slate-700">{note}</div>}
    </td>
  );
}

function Total({ label, value }: { label: string; value?: Amount }) {
  const off = value !== undefined && differs(value, 0);
  return (
    <div className="text-right">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={clsx('text-2xl font-black', off ? 'text-rose-700' : 'text-slate-900')}>
        {value === undefined ? '—' : difference(value)}
      </div>
    </div>
  );
}

export function InvoiceDifferences({ invoice, canMatch }: { invoice: InvoiceDetail; canMatch: boolean }) {
  const snapshot = invoice.snapshot;
  const pairs = pairLines(invoice.items, snapshot?.details ?? []);
  const oldRecord = pairs.some(({ match }) => match && match.expectedDiscount === undefined);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <StatusBadge status={invoice.status} label={labelFor(INVOICE_STATUS_LABELS, invoice.status)} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            <dt className="text-slate-500">Tedarikçi</dt>
            <dd className="font-semibold text-slate-900">{invoice.supplier?.company ?? '—'}</dd>
            <dt className="text-slate-500">Sipariş</dt>
            <dd className="font-mono text-slate-900">{invoice.purchaseOrder?.orderNumber ?? '—'}</dd>
            <dt className="text-slate-500">Mal kabul</dt>
            <dd className="font-mono text-slate-900">{invoice.goodsReceipt?.receiptNumber ?? '—'}</dd>
            <dt className="text-slate-500">Faturayı giren</dt>
            <dd className="text-slate-900">{invoice.createdBy?.name ?? 'Kayıtlı değil'}</dd>
            {invoice.replaces && (
              <>
                <dt className="text-slate-500">Yerine geçtiği fatura</dt>
                <dd className="font-mono text-slate-900">{invoice.replaces.supplierInvoiceNumber}</dd>
              </>
            )}
            {!!invoice.replacedBy?.length && (
              <>
                <dt className="text-slate-500">Yerine girilen fatura</dt>
                <dd className="font-mono text-slate-900">
                  {invoice.replacedBy
                    .map((r) =>
                      r.status === 'CANCELLED' || r.status === 'REJECTED'
                        ? `${r.supplierInvoiceNumber} (${labelFor(INVOICE_STATUS_LABELS, r.status)})`
                        : r.supplierInvoiceNumber
                    )
                    .join(', ')}
                </dd>
              </>
            )}
          </dl>
        </div>
        <div className="flex gap-6">
          <Total label="Toplam fark" value={snapshot?.totalDifference} />
          <Total label="KDV farkı" value={snapshot?.vatDifference} />
        </div>
      </div>

      {!snapshot && (
        <p className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-orange-800">
          {invoice.status === 'CANCELLED'
            ? 'Bu fatura eşleştirilmeden iptal edildi.'
            : `Bu fatura henüz eşleştirilmedi${canMatch ? '; beklenen değerler listedeki «Yeniden Eşleştir» ile hesaplanır.' : '.'}`}
        </p>
      )}
      {oldRecord && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
          Bu eski eşleştirme kaydında beklenen iskonto yok.
        </p>
      )}

      <p className="text-slate-500">Her hücrede üstte faturadaki, altta beklenen değer.</p>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full">
          <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="px-2 py-2 text-left">Kalem</th>
              <th className="px-2 py-2 text-right">Miktar</th>
              <th className="px-2 py-2 text-right">Birim fiyat (₺)</th>
              <th className="px-2 py-2 text-right">İskonto (₺)</th>
              <th className="px-2 py-2 text-right">KDV oranı</th>
              <th className="px-2 py-2 text-right">Satır toplamı (₺)</th>
              <th className="px-2 py-2 text-right">Fark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pairs.map(({ line, match }) => {
              const kinds = match ? differenceKinds(line, match, snapshot?.policySnapshot ?? null) : [];
              return (
                <tr key={line.id}>
                  <th scope="row" className="px-2 py-2 text-left">
                    <div className="font-semibold text-slate-900">{line.variant.product.name}</div>
                    <div className="text-[11px] font-normal text-slate-500">
                      {line.variant.color} · {line.variant.size} · <span className="font-mono">{line.variant.variantSku}</span>
                    </div>
                  </th>
                  <Cell
                    invoiced={formatNumber(line.invoicedQuantity)}
                    expected={match && formatNumber(match.expectedQty)}
                    marked={!!match && line.invoicedQuantity !== match.expectedQty}
                  />
                  <Cell
                    invoiced={amount(line.unitPrice)}
                    expected={match && amount(match.expectedPrice)}
                    marked={!!match && differs(line.unitPrice, match.expectedPrice)}
                  />
                  <Cell
                    invoiced={amount(line.discountAmount)}
                    expected={match?.expectedDiscount === undefined ? undefined : amount(match.expectedDiscount)}
                    // The price is judged at the invoiced quantity, so the discount cell is too. Where that
                    // amount is not the expected one above it, it gets its own line.
                    note={
                      match?.agreedDiscount !== undefined &&
                      match.expectedDiscount !== undefined &&
                      differs(match.agreedDiscount, match.expectedDiscount)
                        ? `${formatNumber(line.invoicedQuantity)} adet için ${amount(match.agreedDiscount)}`
                        : undefined
                    }
                    marked={match?.agreedDiscount !== undefined && differs(line.discountAmount, match.agreedDiscount)}
                  />
                  <Cell
                    invoiced={rate(line.vatRate)}
                    expected={match?.expectedVatRate === undefined ? undefined : rate(match.expectedVatRate)}
                    marked={match?.expectedVatRate !== undefined && differs(line.vatRate, match.expectedVatRate)}
                  />
                  <Cell
                    invoiced={amount(line.lineTotal)}
                    expected={match?.expectedLineTotal === undefined ? undefined : amount(match.expectedLineTotal)}
                    marked={differs(match?.lineTotalDiff ?? 0, 0)}
                  />
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    <div className={clsx('font-bold', differs(match?.lineTotalDiff ?? 0, 0) ? 'text-rose-700' : 'text-slate-500')}>
                      {match?.lineTotalDiff === undefined ? '—' : difference(match.lineTotalDiff)}
                    </div>
                    <div className="mt-1 flex flex-col items-end gap-1">
                      {kinds.map((kind) => (
                        <StatusBadge key={kind} status={kind} label={labelFor(INVOICE_STATUS_LABELS, kind)} size="sm" />
                      ))}
                      {match && kinds.length === 0 && <StatusBadge status="MATCHED" label="Uyuşuyor" size="sm" />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

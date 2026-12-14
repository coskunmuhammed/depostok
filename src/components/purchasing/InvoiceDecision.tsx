'use client';

import React, { useState } from 'react';
import { FormError } from '@/components/ui/FormError';
import { formatDate } from '@/lib/formatters';
import { postJson } from './api';
import type { InvoiceDetail } from './InvoiceDifferences';

const DECIDABLE = ['QUANTITY_MISMATCH', 'PRICE_MISMATCH', 'TAX_MISMATCH', 'MULTIPLE_MISMATCH'];
const OPEN = ['MANUAL_REVIEW', ...DECIDABLE];
const SETTLED_BY: Record<string, string> = { APPROVED: 'Onaylayan', REJECTED: 'Reddeden', CANCELLED: 'İptal eden' };

const secondary =
  'rounded-lg border border-slate-200 bg-white px-4 py-2 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-default';
const danger =
  'rounded-lg border border-rose-200 bg-white px-4 py-2 font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer disabled:cursor-default';

/** How an invoice was settled, or what can still be done with it: correct, cancel, approve, reject. */
export function InvoiceDecision({
  invoice,
  canDecide,
  canMatch,
  onCorrect,
  onDecided,
}: {
  invoice: InvoiceDetail;
  canDecide: boolean;
  canMatch: boolean;
  onCorrect: () => void;
  onDecided: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (SETTLED_BY[invoice.status]) {
    return (
      <section aria-label="Karar" className="mt-4 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <p className="font-semibold text-slate-900">
          {SETTLED_BY[invoice.status]}: {invoice.decidedBy?.name ?? '—'} · {formatDate(invoice.decidedAt, true)}
        </p>
        <p className="whitespace-pre-wrap break-words text-slate-700">Gerekçe: {invoice.decisionReason}</p>
      </section>
    );
  }
  const decides = canDecide && DECIDABLE.includes(invoice.status);
  const corrects = canMatch && OPEN.includes(invoice.status);
  if (!decides && !corrects) return null;

  const send = async (action: 'approve' | 'reject' | 'cancel') => {
    setBusy(true);
    setError('');
    try {
      await postJson(`/api/v1/invoices/${invoice.id}/${action}`, {
        reason,
        // The match this panel shows, so a decision cannot land on an invoice corrected since.
        matchedAt: invoice.snapshot?.matchedAt,
      });
      onDecided();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };
  const blank = !reason.trim();

  return (
    <section aria-label="Karar" className="mt-4 space-y-2 text-xs">
      <FormError message={error} />
      <label className="block font-semibold text-slate-700">
        Gerekçe (zorunlu)
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal text-slate-900"
        />
      </label>
      <p className="text-slate-500">
        {decides ? 'Kaydedilen karar değiştirilemez.' : 'İptal edilen fatura geri alınamaz.'}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {corrects && (
            <>
              <button type="button" onClick={onCorrect} disabled={busy} className={secondary}>
                Faturayı düzelt
              </button>
              <button type="button" onClick={() => send('cancel')} disabled={busy || blank} className={secondary}>
                İptal et
              </button>
            </>
          )}
        </div>
        <div className="flex gap-2">
          {decides && (
            <>
              <button type="button" onClick={() => send('reject')} disabled={busy || blank} className={danger}>
                Reddet
              </button>
              <button
                type="button"
                onClick={() => send('approve')}
                disabled={busy || blank}
                className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer disabled:cursor-default"
              >
                Farkı onayla
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

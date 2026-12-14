'use client';

import React, { useState } from 'react';
import { FormError } from '@/components/ui/FormError';
import { formatDate } from '@/lib/formatters';
import { postJson } from './api';
import type { InvoiceDetail } from './InvoiceDifferences';

const DECIDABLE = ['QUANTITY_MISMATCH', 'PRICE_MISMATCH', 'TAX_MISMATCH', 'MULTIPLE_MISMATCH'];

/** The recorded approval or rejection of a difference, or the form that makes one. */
export function InvoiceDecision({
  invoice,
  canDecide,
  onDecided,
}: {
  invoice: InvoiceDetail;
  canDecide: boolean;
  onDecided: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (invoice.status === 'APPROVED' || invoice.status === 'REJECTED') {
    return (
      <section aria-label="Karar" className="mt-4 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <p className="font-semibold text-slate-900">
          {invoice.status === 'APPROVED' ? 'Onaylayan' : 'Reddeden'}: {invoice.decidedBy?.name ?? '—'} ·{' '}
          {formatDate(invoice.decidedAt, true)}
        </p>
        <p className="whitespace-pre-wrap break-words text-slate-700">Gerekçe: {invoice.decisionReason}</p>
      </section>
    );
  }
  if (!canDecide || !DECIDABLE.includes(invoice.status)) return null;

  const decide = async (action: 'approve' | 'reject') => {
    setBusy(true);
    setError('');
    try {
      await postJson(`/api/v1/invoices/${invoice.id}/${action}`, { reason });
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-slate-500">Kaydedilen karar değiştirilemez.</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => decide('reject')}
            disabled={busy || blank}
            className="rounded-lg border border-rose-200 bg-white px-4 py-2 font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer disabled:cursor-default"
          >
            Reddet
          </button>
          <button
            type="button"
            onClick={() => decide('approve')}
            disabled={busy || blank}
            className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer disabled:cursor-default"
          >
            Farkı onayla
          </button>
        </div>
      </div>
    </section>
  );
}

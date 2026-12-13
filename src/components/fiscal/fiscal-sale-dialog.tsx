'use client';

import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { FiscalState } from '@/lib/services/fiscal-service';

interface Props {
  /** `notice` is why an earlier sale is being shown; the next answer about it drops it. */
  state: FiscalState & { notice?: string };
  onChange: (state: FiscalState) => void;
  onClose: () => void;
}

const TITLES: Record<string, string> = {
  PENDING: 'Fiş henüz yazar kasaya gönderilmedi',
  SENDING: 'Yazar kasada ödeme bekleniyor',
  FAILED: 'Fiş kesilemedi',
  UNKNOWN: 'Fişin sonucu bilinmiyor',
  PAID: 'Kart çekildi, fiş basılamadı',
  NEEDS_NUMBER: 'Fiş numarası gerekiyor',
};

const BUTTON = 'px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50';

/** A sale that is not finished until the fiscal device has printed its receipt. */
export function FiscalSaleDialog({ state, onChange, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptNo, setReceiptNo] = useState('');
  const status = state.jobStatus ?? 'PENDING';
  const waiting = state.saleStatus === 'AWAITING_FISCAL';

  const run = async (action: 'send' | 'cancel' | 'confirm' | 'not-printed') => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/fiscal/sales/${state.saleId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, receiptNo }),
      });
      const data = await res.json();
      if (data.success) onChange(data.data);
      else setError(data.error || 'İşlem yapılamadı');
    } catch {
      setError('Sunucuya ulaşılamadı. İşlemin sonucunu görmek için yeniden deneyin.');
    } finally {
      setBusy(false);
    }
  };

  const title = !waiting
    ? state.saleStatus === 'CANCELLED'
      ? 'Satış iptal edildi'
      : state.receiptNo ? 'Fiş kesildi' : 'Fatura kesildi'
    : busy
      ? 'Yazar kasada işlem sürüyor'
      : TITLES[status];

  return (
    <div role="dialog" aria-label="Yazar kasa fişi" className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-slate-100">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            {(busy || status === 'SENDING') && waiting && <RefreshCw className="w-4 h-4 animate-spin" />}
            {title}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {state.saleNumber} · {state.total.toFixed(2)} ₺
          </p>
        </div>

        {state.notice && <p className="text-sm text-amber-300">{state.notice}</p>}
        {state.receiptNo && <p className="text-sm">Fiş numarası: <strong>{state.receiptNo}</strong></p>}
        {state.invoiceNo && state.saleStatus !== 'CANCELLED' && (
          <p className="text-sm">
            e-Arşiv faturası: <strong>{state.invoiceNo}</strong>{' '}
            <a href={`/api/v1/fiscal/sales/${state.saleId}/invoice`} target="_blank" rel="noreferrer" className="text-sky-400 underline">
              PDF
            </a>
          </p>
        )}
        {state.saleStatus === 'CANCELLED' && (
          <p className="text-sm text-slate-300">Stok geri alındı. Sepet duruyorsa ödeme tipini değiştirip yeniden satabilirsiniz.</p>
        )}
        {waiting && !busy && state.message && <p className="text-sm text-amber-300">{state.message}</p>}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}

        {waiting && (status === 'UNKNOWN' || status === 'NEEDS_NUMBER') && (
          <div className="flex gap-2">
            <label className="flex-1 text-xs text-slate-400">
              Z ve fiş numarası
              <input
                value={receiptNo}
                onChange={(e) => setReceiptNo(e.target.value)}
                placeholder="0023_0004"
                className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100"
              />
            </label>
            <button disabled={busy || !receiptNo} onClick={() => run('confirm')} className={`${BUTTON} bg-emerald-600 self-end`}>
              Fişi kaydet
            </button>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {waiting && (status === 'PENDING' || status === 'FAILED') && (
            <button disabled={busy} onClick={() => run('cancel')} className={`${BUTTON} bg-rose-700`}>
              Satışı iptal et
            </button>
          )}
          {waiting && status === 'UNKNOWN' && (
            <button disabled={busy} onClick={() => run('not-printed')} className={`${BUTTON} bg-rose-700`}>
              Fiş basılmadı (yönetici)
            </button>
          )}
          <button disabled={busy} onClick={onClose} className={`${BUTTON} bg-slate-800`}>
            {waiting ? 'Sonra' : 'Kapat'}
          </button>
          {waiting && status !== 'NEEDS_NUMBER' && (
            <button disabled={busy} onClick={() => run('send')} className={`${BUTTON} bg-sky-600`}>
              {status === 'UNKNOWN' || status === 'SENDING' ? 'Cihazı sorgula' : status === 'PENDING' ? 'Yazar kasaya gönder' : 'Yeniden dene'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';

interface Props {
  sessionId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Cash put into or taken out of the drawer outside a sale. */
export function CashMovementModal({ sessionId, onClose, onSaved }: Props) {
  const movements = useApi<any[]>(`/api/v1/pos/cash-movements?registerSessionId=${sessionId}`);
  const [type, setType] = useState<'CASH_IN' | 'CASH_OUT'>('CASH_IN');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseMoneyInput(amount);
    if (value === null) {
      setError(`Tutar anlaşılmadı. ${MONEY_INPUT_HINT}`);
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await api('/api/v1/pos/cash-movements', {
        method: 'POST',
        body: JSON.stringify({ registerSessionId: sessionId, type, amount: value, reason }),
      });
      setAmount('');
      setReason('');
      movements.reload();
      onSaved(type === 'CASH_IN' ? 'Nakit girişi kaydedildi' : 'Nakit çıkışı kaydedildi');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const field = 'w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-bold text-white focus:border-sky-500 focus:outline-none';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div role="dialog" aria-label="Kasa nakit hareketi" className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[95vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-extrabold text-lg text-white">KASA GİRİŞ / ÇIKIŞ</h3>
          <button onClick={onClose} aria-label="Kapat" className="text-slate-400 hover:text-white p-1">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {([['CASH_IN', 'Nakit Girişi'], ['CASH_OUT', 'Nakit Çıkışı']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={type === value}
                onClick={() => setType(value)}
                className={`py-2.5 rounded-xl border font-bold text-xs ${type === value ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="block text-xs font-bold text-slate-400">
            Tutar (₺)
            <input autoFocus required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
          </label>
          <label className="block text-xs font-bold text-slate-400">
            Açıklama / Sebep
            <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Örn: bozuk para takviyesi" className={field} />
          </label>
          {error && <p role="alert" className="text-xs font-bold text-rose-400">{error}</p>}
          <button type="submit" disabled={isSaving} className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-sm rounded-xl">
            Hareketi Kaydet
          </button>
        </form>

        <div className="space-y-1">
          <h4 className="text-xs font-bold text-slate-400 uppercase">Bu oturumdaki hareketler</h4>
          {movements.error && <p className="text-xs text-rose-400">{movements.error}</p>}
          {movements.data?.length === 0 && <p className="text-xs text-slate-500">Henüz hareket yok.</p>}
          {movements.data?.map((m) => (
            <div key={m.id} className="flex justify-between gap-3 text-xs border-b border-slate-800 py-2">
              <div>
                <div className="font-bold text-white">{m.reason}</div>
                <div className="text-slate-500">{formatDate(m.createdAt, true)} · {m.createdBy?.name}</div>
              </div>
              <div className={`font-extrabold ${m.type === 'CASH_OUT' || m.type === 'RETURN_CASH_OUT' ? 'text-rose-400' : 'text-emerald-400'}`}>
                {m.type === 'CASH_OUT' || m.type === 'RETURN_CASH_OUT' ? '-' : '+'}{formatCurrency(Number(m.amount))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

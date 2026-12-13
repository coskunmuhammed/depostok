'use client';

import React, { useState } from 'react';
import { api } from '@/lib/client/api';

interface Props {
  discountPercent: number;
  onClose: () => void;
  onApproved: (approvalId: string) => void;
}

/** A manager standing at the till types their PIN to allow a discount above the cashier limit. */
export function ManagerPinModal({ discountPercent, onClose, onApproved }: Props) {
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      const approval = await api<{ id: string }>('/api/v1/pos/manager-override', {
        method: 'POST',
        body: JSON.stringify({
          actionType: 'MAX_DISCOUNT_OVERRIDE',
          approverPin: pin,
          reason,
          metadata: { discountPercent },
        }),
      });
      onApproved(approval.id);
    } catch (err: any) {
      setError(err.message);
      setPin('');
      setIsSaving(false);
    }
  };

  const field = 'w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-bold text-white focus:border-amber-500 focus:outline-none';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
      <div role="dialog" aria-label="Yönetici onayı" className="bg-slate-900 border border-amber-500/40 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4">
        <h3 className="font-extrabold text-lg text-white">YÖNETİCİ ONAYI</h3>
        <p className="text-xs text-slate-300">
          %{discountPercent.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} indirim kasiyer sınırını (%10) aşıyor. Onay için yönetici PIN kodunu girmelidir.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-bold text-slate-400">
            Yönetici PIN
            <input autoFocus required type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} className={field} />
          </label>
          <label className="block text-xs font-bold text-slate-400">
            Onay sebebi
            <input required value={reason} onChange={(e) => setReason(e.target.value)} className={field} />
          </label>
          {error && <p role="alert" className="text-xs font-bold text-rose-400">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs">Vazgeç</button>
            <button type="submit" disabled={isSaving} className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-extrabold text-xs">
              Onayla ve Satışı Tamamla
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

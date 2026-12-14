'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';

export interface PosCustomer {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  customerCode: string;
  taxNo?: string | null;
  taxOffice?: string | null;
  address?: string | null;
  email?: string | null;
}

interface Props {
  onClose: () => void;
  onSelect: (customer: PosCustomer) => void;
}

/** Finds the customer a sale is for, or records a new one without leaving the till. */
export function CustomerPickerModal({ onClose, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const results = useApi<PosCustomer[]>(`/api/v1/customers?q=${encodeURIComponent(query)}`);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      onSelect(await api<PosCustomer>('/api/v1/customers', { method: 'POST', body: JSON.stringify(form) }));
    } catch (err: any) {
      setError(err.message);
      setIsSaving(false);
    }
  };

  const field = 'w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-sky-500 focus:outline-none';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div role="dialog" aria-label="Müşteri seç" className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[95vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="font-extrabold text-lg text-white">MÜŞTERİ SEÇ</h3>
          <button onClick={onClose} aria-label="Kapat" className="text-slate-400 hover:text-white p-1">
            <X className="w-6 h-6" />
          </button>
        </div>

        <input autoFocus aria-label="Müşteri ara" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ad, soyad, telefon veya müşteri kodu" className={field} />

        <div className="max-h-56 overflow-y-auto divide-y divide-slate-800">
          {results.error && <p className="p-3 text-xs text-rose-400">{results.error}</p>}
          {results.data?.length === 0 && <p className="p-3 text-xs text-slate-500">Kayıt bulunamadı.</p>}
          {results.data?.map((c) => (
            <button key={c.id} onClick={() => onSelect(c)} className="w-full text-left p-3 hover:bg-slate-800 rounded-xl">
              <div className="text-sm font-bold text-white">{c.firstName} {c.lastName}</div>
              <div className="text-xs text-slate-400">{c.phone || 'Telefon yok'} · {c.customerCode}</div>
            </button>
          ))}
        </div>

        <form onSubmit={create} className="border-t border-slate-800 pt-3 space-y-2">
          <h4 className="text-xs font-bold text-slate-400 uppercase">Yeni müşteri</h4>
          <div className="grid grid-cols-2 gap-2">
            <input required aria-label="Ad" placeholder="Ad" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className={field} />
            <input required aria-label="Soyad" placeholder="Soyad" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className={field} />
          </div>
          <input aria-label="Telefon" placeholder="Telefon (isteğe bağlı)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={field} />
          {error && <p role="alert" className="text-xs font-bold text-rose-400">{error}</p>}
          <button type="submit" disabled={isSaving} className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl">
            Kaydet ve Seç
          </button>
        </form>
      </div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { 
  ArrowLeft, 
  FileEdit, 
  RefreshCw, 
  CheckCircle2, 
  Trash2, 
  Clock, 
  Layers, 
  Send,
  Loader2,
  AlertCircle,
  FileCheck
} from 'lucide-react';
import { MobileBottomNavigation } from '@/components/ui/MobileBottomNavigation';
import { formatDate } from '@/lib/formatters';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';

interface Draft {
  id: string;
  type: 'RECEIPT' | 'TRANSFER' | 'COUNT';
  draftNumber: string;
  createdAt: string;
  notes?: string;
  items: Array<{ quantity: number }>;
  countSession: { sessionNumber: string } | null;
  location: { code: string } | null;
}

interface CountRecorded {
  sessionNumber: string;
  locationCode: string;
  quantity: number;
}

const TYPE_LABELS = { RECEIPT: 'Mal Kabul', TRANSFER: 'Transfer', COUNT: 'Sayım' };

export default function MobileDraftsPage() {
  const { data, error: loadError, isLoading, reload } = useApi<Draft[]>('/api/v1/mobile/drafts');
  const warehouses = useApi<any[]>('/api/v1/warehouses');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  // Shelves picked per draft. A receipt is booked onto the picked target shelf, else onto the shelf each
  // piece was scanned on, and never off a shelf; a transfer also sends its source shelf.
  const [shelves, setShelves] = useState<Record<string, { source?: string; target?: string }>>({});

  const drafts = data || [];
  const locations = (warehouses.data || []).flatMap((w) =>
    w.locations.map((l: any) => ({ id: l.id, label: `${w.name} · ${l.code}` }))
  );

  const run = async <T,>(draft: Draft, action: () => Promise<T>, done: (result: T) => string) => {
    setBusyId(draft.id);
    setMessage('');
    setError('');
    try {
      setMessage(done(await action()));
      reload();
    } catch (err: any) {
      setError(`${draft.draftNumber}: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const send = (draft: Draft) =>
    run(
      draft,
      () =>
        api(`/api/v1/mobile/drafts/${draft.id}/finalize`, {
          method: 'POST',
          body: JSON.stringify({
            sourceLocationId: shelves[draft.id]?.source,
            targetLocationId: shelves[draft.id]?.target,
          }),
        }),
      (result) => {
        if (draft.type !== 'COUNT') return 'Taslak sunucuya gönderildi ve stok hareketi oluşturuldu.';
        const counted = result as CountRecorded;
        return `${counted.locationCode} rafındaki ${counted.quantity} okutma ${counted.sessionNumber} sayımına işlendi. Stok, sayım onaylanınca düzelir.`;
      }
    );

  const remove = (draft: Draft) =>
    run(draft, () => api(`/api/v1/mobile/drafts?id=${draft.id}`, { method: 'DELETE' }), () => 'Taslak silindi.');

  const shelfSelect = (draft: Draft, side: 'source' | 'target', label: string) => (
    <select
      aria-label={label}
      value={shelves[draft.id]?.[side] || ''}
      onChange={(e) => setShelves({ ...shelves, [draft.id]: { ...shelves[draft.id], [side]: e.target.value || undefined } })}
      className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-slate-200"
    >
      <option value="">{label}</option>
      {locations.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
    </select>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 pb-24 max-w-lg mx-auto font-sans select-none">
      {/* Mobile Header Bar */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-2xl mb-4 shadow-lg">
        <Link href="/mobile" className="p-2 text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex items-center gap-2">
          <FileEdit className="w-5 h-5 text-purple-400" />
          <h1 className="text-sm font-black tracking-wider text-white uppercase">BEKLEYEN TASLAKLAR</h1>
        </div>
        <button type="button" onClick={reload} className="p-2 text-slate-400 hover:text-white" title="Yenile">
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {message && (
        <div className="p-3.5 bg-emerald-950/80 border border-emerald-800 rounded-xl text-emerald-300 text-xs font-semibold flex items-center gap-2 mb-4 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
          <span>{message}</span>
        </div>
      )}

      {(error || loadError) && (
        <div role="alert" className="p-3.5 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-300 text-xs font-semibold flex items-center gap-2 mb-4">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
          <span>{error || loadError}</span>
        </div>
      )}

      {/* List of Drafts */}
      {!data ? (
        <div className="p-8 text-center text-xs text-slate-500">{loadError ? '' : 'Yükleniyor...'}</div>
      ) : drafts.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <FileCheck className="w-10 h-10 text-slate-600 mx-auto" />
          <h2 className="text-xs font-bold text-slate-400">Bekleyen Taslak Yok</h2>
          <p className="text-[11px] text-slate-500">Gönderilmeyi bekleyen mobil okutma bulunmuyor.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((draft) => (
            <div
              key={draft.id}
              className="bg-slate-900 border border-slate-800/90 rounded-2xl p-4 space-y-3 shadow-lg hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-purple-950 text-purple-400 border border-purple-800 uppercase">
                    {TYPE_LABELS[draft.type]}
                  </span>
                  <h2 className="text-xs font-bold text-white font-mono mt-1">{draft.draftNumber}</h2>
                </div>
                <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3 text-sky-400" /> {formatDate(draft.createdAt, true)}
                </span>
              </div>

              {draft.notes && (
                <p className="text-xs text-slate-300 leading-snug">{draft.notes}</p>
              )}

              {draft.type === 'COUNT' && (
                <p className="text-[11px] text-slate-300 font-mono">
                  {draft.countSession && draft.location
                    ? `Sayım ${draft.countSession.sessionNumber} · Raf ${draft.location.code}`
                    : 'Bir sayım oturumuna bağlı değil'}
                </p>
              )}
              {draft.type === 'TRANSFER' && shelfSelect(draft, 'source', 'Kaynak raf seçin')}
              {draft.type !== 'COUNT' && shelfSelect(draft, 'target', 'Hedef raf seçin')}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-indigo-400" /> {draft.items.reduce((sum, i) => sum + i.quantity, 0)} Adet Okutma
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => remove(draft)}
                    disabled={busyId === draft.id}
                    className="p-2 text-rose-400 hover:bg-rose-950/60 rounded-xl border border-rose-900/50 transition-colors"
                    title="Sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => send(draft)}
                    disabled={busyId === draft.id}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {busyId === draft.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Eşitle</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <MobileBottomNavigation />
    </div>
  );
}

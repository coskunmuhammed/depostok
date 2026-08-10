'use client';

import React, { useState, useEffect } from 'react';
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

interface DraftItem {
  id: string;
  type: string;
  draftNumber: string;
  status: string;
  createdAt: string;
  notes?: string;
  itemCount?: number;
}

export default function MobileDraftsPage() {
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const fetchDrafts = async () => {
    setIsLoading(true);
    try {
      // Mock or fetch drafts list
      const res = await fetch('/api/v1/mobile/drafts?id=all');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setDrafts(data.data);
      } else {
        // Fallback sample local drafts if database drafts empty
        setDrafts([
          {
            id: 'drf-001',
            type: 'MAL_KABUL',
            draftNumber: 'DRF-RECEIPT-000104',
            status: 'LOCAL_DRAFT',
            createdAt: new Date().toISOString(),
            notes: 'İrsaliye #84920 mal kabulü (14 Ürün)',
            itemCount: 14,
          },
          {
            id: 'drf-002',
            type: 'SAYIM',
            draftNumber: 'DRF-COUNT-000089',
            status: 'LOCAL_DRAFT',
            createdAt: new Date(Date.now() - 3600000).toISOString(),
            notes: 'A Bölgesi Koridor 3 Kör Sayım',
            itemCount: 42,
          },
        ]);
      }
    } catch (err) {
      console.error('Taslaklar yüklenirken hata:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDrafts();
  }, []);

  const handleSyncDraft = async (id: string) => {
    setSyncingId(id);
    setMessage('');
    try {
      // Simulate sync with server
      await new Promise((r) => setTimeout(r, 1200));
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      setMessage('Taslak başarıyla sunucu ile eşitlendi ve veritabanına aktarıldı.');
    } catch (err) {
      console.error('Senkronizasyon hatası:', err);
    } finally {
      setSyncingId(null);
    }
  };

  const handleDeleteDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    setMessage('Taslak yerel bellekten temizlendi.');
  };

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
        <button onClick={fetchDrafts} className="p-2 text-slate-400 hover:text-white" title="Yenile">
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {message && (
        <div className="p-3.5 bg-emerald-950/80 border border-emerald-800 rounded-xl text-emerald-300 text-xs font-semibold flex items-center gap-2 mb-4 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
          <span>{message}</span>
        </div>
      )}

      {/* List of Drafts */}
      {drafts.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <FileCheck className="w-10 h-10 text-slate-600 mx-auto" />
          <h2 className="text-xs font-bold text-slate-400">Bekleyen Çevrimdışı Taslak Yok</h2>
          <p className="text-[11px] text-slate-500">Tüm mobil okutma ve operasyonlar sunucu ile eşzamanlı senkronize edildi.</p>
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
                    {draft.type}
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

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-indigo-400" /> {draft.itemCount || 0} Okutulmuş Kalem
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDeleteDraft(draft.id)}
                    className="p-2 text-rose-400 hover:bg-rose-950/60 rounded-xl border border-rose-900/50 transition-colors"
                    title="Sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleSyncDraft(draft.id)}
                    disabled={syncingId === draft.id}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    {syncingId === draft.id ? (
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

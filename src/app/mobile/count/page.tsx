'use client';

import React, { useState, useEffect } from 'react';
import CameraScanner from '@/components/scanner/CameraScanner';
import HardwareHidListener from '@/components/scanner/HardwareHidListener';
import { ArrowLeft, RotateCcw, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import Link from 'next/link';

export default function MobileCountPage() {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [scanList, setScanList] = useState<Array<{ barcode: string; count: number }>>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize Count Draft on mount
  useEffect(() => {
    const initDraft = async () => {
      try {
        const res = await fetch('/api/v1/mobile/drafts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'CREATE_DRAFT', type: 'COUNT' }),
        });
        const data = await res.json();
        if (res.ok && data.data?.id) {
          setDraftId(data.data.id);
        }
      } catch (err: any) {
        console.error('Draft init error:', err);
      }
    };
    initDraft();
  }, []);

  const handleScan = async (code: string) => {
    if (!draftId) return;

    setScanList((prev) => {
      const idx = prev.findIndex((item) => item.barcode === code);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx].count += 1;
        return copy;
      }
      return [{ barcode: code, count: 1 }, ...prev];
    });

    try {
      await fetch('/api/v1/mobile/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ADD_SCAN', draftId, barcode: code }),
      });
    } catch (e) {
      console.error('Scan event save error:', e);
    }
  };

  const handleUndoLast = async () => {
    if (!draftId || scanList.length === 0) return;

    try {
      const res = await fetch('/api/v1/mobile/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UNDO_LAST', draftId }),
      });

      if (res.ok) {
        setScanList((prev) => {
          if (prev.length === 0) return [];
          const first = prev[0];
          if (first.count > 1) {
            return [{ ...first, count: first.count - 1 }, ...prev.slice(1)];
          }
          return prev.slice(1);
        });
        setMessage('Son okutma geri alındı.');
        setTimeout(() => setMessage(null), 2000);
      }
    } catch (e: any) {
      setError('Geri alma başarısız oldu.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 space-y-4 max-w-md mx-auto">
      <HardwareHidListener onScan={handleScan} />

      {/* Top Header */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-2xl">
        <Link href="/mobile" className="p-2 text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider text-center">
            Hızlı Stok Sayım Modu
          </h1>
          <p className="text-[9px] text-slate-400 font-mono text-center">Seri Okutma & Taslak Kayıt</p>
        </div>
        <button
          onClick={handleUndoLast}
          disabled={scanList.length === 0}
          className="p-2 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-xl hover:bg-amber-500/20 transition-all disabled:opacity-30"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Camera Scanner View */}
      <CameraScanner onScan={handleScan} scannerMode="COUNT" debounceMs={200} />

      {/* Scan Counter Banner */}
      <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl flex justify-between items-center">
        <span className="text-xs font-medium text-slate-300">Toplam Sayılan Kalem</span>
        <span className="text-xl font-black text-amber-400 font-mono">
          {scanList.reduce((acc, curr) => acc + curr.count, 0)}
        </span>
      </div>

      {message && (
        <div className="bg-emerald-950/60 border border-emerald-800/40 text-emerald-300 p-2.5 rounded-xl text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Live Scan List */}
      <div className="space-y-2">
        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Okutulan Barkodlar</h2>
        {scanList.length === 0 ? (
          <p className="text-xs text-slate-600 italic text-center py-4">Henüz barkod okutulmadı.</p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {scanList.map((item, idx) => (
              <div
                key={idx}
                className="flex justify-between items-center bg-slate-900 border border-slate-800 p-2.5 rounded-xl text-xs"
              >
                <span className="font-mono text-cyan-300 font-bold">{item.barcode}</span>
                <span className="bg-amber-500/20 border border-amber-500/30 text-amber-300 px-2.5 py-0.5 rounded-md font-extrabold font-mono">
                  x{item.count}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

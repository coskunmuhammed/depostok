'use client';

import React, { useState, useEffect } from 'react';
import CameraScanner from '@/components/scanner/CameraScanner';
import HardwareHidListener from '@/components/scanner/HardwareHidListener';
import { ArrowLeft, RotateCcw, Save, CheckCircle2, AlertCircle, EyeOff, Eye, Pause, Volume2, VolumeX } from 'lucide-react';
import Link from 'next/link';
import { MobileBottomNavigation } from '@/components/ui/MobileBottomNavigation';

export default function MobileCountPage() {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [scanList, setScanList] = useState<Array<{ barcode: string; count: number }>>([]);
  const [isBlindCount, setIsBlindCount] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const triggerFeedback = () => {
    // Web Audio API Beep
    if (soundEnabled && typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 987.77; // B5 pitch beep
          gain.gain.value = 0.15;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.08);
        }
      } catch (e) {
        // Safe fallback if blocked
      }
    }

    // Hardware Tactile Vibration
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(60);
      } catch {
        // Vibration is optional; some devices refuse it.
      }
    }
  };

  const handleScan = async (code: string) => {
    triggerFeedback();
    setScanList((prev) => {
      const idx = prev.findIndex((item) => item.barcode === code);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx].count += 1;
        return copy;
      }
      return [{ barcode: code, count: 1 }, ...prev];
    });

    if (draftId) {
      try {
        await fetch('/api/v1/mobile/drafts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'ADD_SCAN', draftId, barcode: code }),
        });
      } catch (err) {
        console.error('Scan sync error:', err);
      }
    }
  };

  const handleUndo = () => {
    if (scanList.length === 0) return;
    setScanList((prev) => {
      const [first, ...rest] = prev;
      if (first.count > 1) {
        return [{ ...first, count: first.count - 1 }, ...rest];
      }
      return rest;
    });
    setMessage('Son okutma geri alındı.');
    setTimeout(() => setMessage(null), 2000);
  };

  const handleFinalize = async () => {
    if (!draftId || scanList.length === 0) {
      setError('Kaydedilecek okutulmuş stok ürünü yok.');
      return;
    }

    try {
      const res = await fetch(`/api/v1/mobile/drafts/${draftId}/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Taslak kaydedilemedi.');

      setMessage('Sayım oturumu başarıyla sunucuya gönderildi.');
      setScanList([]);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const totalCount = scanList.reduce((acc, item) => acc + item.count, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 pb-24 space-y-4 max-w-md mx-auto font-sans select-none">
      <HardwareHidListener onScan={handleScan} />

      {/* Header Controls */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-2xl">
        <Link href="/mobile" className="p-2 text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="text-center">
          <h1 className="text-xs font-extrabold text-white uppercase tracking-wider">Mobil Stok Sayımı</h1>
          <span className="text-[10px] text-cyan-400 font-mono">Taslak #: {draftId ? draftId.slice(0, 8) : '...'}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 text-slate-400 hover:text-white transition-colors"
            title="Sesli Geri Bildirim"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
          <button
            onClick={() => setIsBlindCount(!isBlindCount)}
            className="p-2 text-slate-400 hover:text-white transition-colors"
            title={isBlindCount ? 'Kör Sayım Aktif' : 'Sayım Miktarı Görünür'}
          >
            {isBlindCount ? <EyeOff className="w-4 h-4 text-amber-400" /> : <Eye className="w-4 h-4 text-cyan-400" />}
          </button>
        </div>
      </div>

      {/* Camera Viewfinder */}
      <CameraScanner onScan={handleScan} scannerMode="COUNT" />

      {/* Main Counter Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xl">
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Okutulan Kalem Sayısı</span>
          <span className="text-2xl font-black text-white">{scanList.length} Çeşit</span>
        </div>
        <div className="text-right">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Toplam Adet</span>
          <span className="text-3xl font-black text-cyan-400">
            {isBlindCount ? '***' : totalCount}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={handleUndo}
          disabled={scanList.length === 0}
          className="flex items-center justify-center space-x-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 py-3 rounded-xl text-xs font-bold transition-all disabled:opacity-40"
        >
          <RotateCcw className="w-4 h-4 text-amber-400" />
          <span>Geri Al</span>
        </button>

        <button
          onClick={handleFinalize}
          disabled={scanList.length === 0}
          className="flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl text-xs font-bold transition-all disabled:opacity-40 shadow-lg"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Sayımı Tamamla</span>
        </button>
      </div>

      {/* Toasts */}
      {message && (
        <div className="bg-emerald-950/80 border border-emerald-800/60 text-emerald-300 p-3 rounded-xl text-xs text-center font-semibold animate-fade-in">
          {message}
        </div>
      )}
      {error && (
        <div className="bg-rose-950/80 border border-rose-800/60 text-rose-300 p-3 rounded-xl text-xs text-center font-semibold flex items-center justify-center gap-2 animate-fade-in">
          <AlertCircle className="w-4 h-4 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Scanned Items List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Son Okutulanlar</h3>
        {scanList.length === 0 ? (
          <p className="text-xs text-slate-600 italic py-2 text-center">Barkod okutulmayı bekliyor...</p>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {scanList.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between bg-slate-950 border border-slate-800/80 px-3 py-2 rounded-xl text-xs">
                <span className="font-mono text-cyan-400">{item.barcode}</span>
                <span className="font-bold text-white bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                  {isBlindCount ? 'Okutuldu' : `${item.count} Adet`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <MobileBottomNavigation />
    </div>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import CameraScanner from '@/components/scanner/CameraScanner';
import HardwareHidListener from '@/components/scanner/HardwareHidListener';
import { ArrowLeft, RotateCcw, CheckCircle2, AlertCircle, EyeOff, Eye, Volume2, VolumeX, MapPin } from 'lucide-react';
import Link from 'next/link';
import { MobileBottomNavigation } from '@/components/ui/MobileBottomNavigation';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';

interface CountSession {
  id: string;
  sessionNumber: string;
  status: string;
  warehouse: { name: string };
}

interface ShelfDraft {
  id: string;
  draftNumber: string;
  location: { code: string };
  countSession: { sessionNumber: string };
}

interface ScanLine {
  barcode: string;
  count: number;
}

interface ScanEvent {
  barcode: string;
  isReversed: boolean;
}

/** The draft's standing scans as lines, the most recently scanned barcode first. */
function linesFrom(newestFirst: ScanEvent[]): ScanLine[] {
  const lines: ScanLine[] = [];
  for (const event of newestFirst) {
    if (event.isReversed) continue;
    const line = lines.find((l) => l.barcode === event.barcode);
    if (line) line.count += 1;
    else lines.push({ barcode: event.barcode, count: 1 });
  }
  return lines;
}

export default function MobileCountPage() {
  const sessions = useApi<CountSession[]>('/api/v1/count-sessions');
  const running = (sessions.data || []).filter((s) => s.status === 'IN_PROGRESS');
  const [sessionId, setSessionId] = useState('');
  const [shelfInput, setShelfInput] = useState('');
  const [draft, setDraft] = useState<ShelfDraft | null>(null);
  const [scanList, setScanList] = useState<ScanLine[]>([]);
  const [isBlindCount, setIsBlindCount] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Scans, undos and the save reach the server one at a time and in the order they were made,
  // so "undo" always takes back the scan the server recorded last.
  const queue = useRef<Promise<void>>(Promise.resolve());
  // The open shelf as the queue sees it. Each queued step reads it when its turn comes, not when it was
  // queued, so a product scanned while its shelf is still opening is counted on that shelf.
  const openDraft = useRef<ShelfDraft | null>(null);
  const showDraft = (next: ShelfDraft | null) => {
    openDraft.current = next;
    setDraft(next);
  };

  const onlySessionId = running.length === 1 ? running[0].id : '';
  useEffect(() => {
    if (!sessionId && onlySessionId) setSessionId(onlySessionId);
  }, [sessionId, onlySessionId]);

  const enqueue = (work: () => Promise<void>) => {
    queue.current = queue.current.then(async () => {
      try {
        await work();
      } catch (err: any) {
        setMessage(null);
        setError(err.message);
      }
    });
  };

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
      } catch {
        // Browsers may block audio until the page is touched; the scan still counts.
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

  const openShelfNow = async (shelf: string) => {
    if (!sessionId) throw new Error('Önce sayım oturumunu seçin.');
    setError(null);
    setMessage(null);
    const opened = await api<ShelfDraft>('/api/v1/mobile/drafts', {
      method: 'POST',
      body: JSON.stringify({ action: 'CREATE_DRAFT', type: 'COUNT', countSessionId: sessionId, shelf }),
    });
    // An open draft of this shelf is reused, so its earlier scans come back on screen.
    const details = await api<{ scanEvents: ScanEvent[] }>(`/api/v1/mobile/drafts?id=${opened.id}`);
    setScanList(linesFrom(details.scanEvents));
    showDraft(opened);
    setShelfInput('');
  };

  const openShelf = (shelf: string) => enqueue(() => openShelfNow(shelf));

  // With no shelf open, a scan is the shelf's barcode; after that, scans are products on it.
  const handleScan = (code: string) =>
    enqueue(async () => {
      if (!openDraft.current) {
        await openShelfNow(code);
        return;
      }
      await api('/api/v1/mobile/drafts', {
        method: 'POST',
        body: JSON.stringify({ action: 'ADD_SCAN', draftId: openDraft.current.id, barcode: code }),
      });
      triggerFeedback();
      setError(null);
      setScanList((prev) => {
        const line = prev.find((l) => l.barcode === code);
        return [{ barcode: code, count: (line?.count ?? 0) + 1 }, ...prev.filter((l) => l !== line)];
      });
    });

  const handleUndo = () =>
    enqueue(async () => {
      if (!openDraft.current) return;
      const undone = await api<{ barcode: string }>('/api/v1/mobile/drafts', {
        method: 'POST',
        body: JSON.stringify({ action: 'UNDO_LAST', draftId: openDraft.current.id }),
      });
      setScanList((prev) =>
        prev
          .map((l) => (l.barcode === undone.barcode ? { ...l, count: l.count - 1 } : l))
          .filter((l) => l.count > 0)
      );
      setError(null);
      setMessage(`Son okutma geri alındı: ${undone.barcode}`);
    });

  const handleSave = () =>
    enqueue(async () => {
      if (!openDraft.current) return;
      const saved = await api<{ sessionNumber: string; locationCode: string; quantity: number }>(
        `/api/v1/mobile/drafts/${openDraft.current.id}/finalize`,
        { method: 'POST', body: '{}' }
      );
      showDraft(null);
      setScanList([]);
      setError(null);
      setMessage(
        `${saved.locationCode} rafındaki ${saved.quantity} okutma ${saved.sessionNumber} sayımına işlendi. ` +
          'Stok, sayım masaüstünde tamamlanıp onaylanınca düzelir.'
      );
    });

  const handleChangeShelf = () => {
    const unsaved = scanList.length > 0;
    enqueue(async () => {
      const closing = openDraft.current;
      if (!closing) return;
      showDraft(null);
      setScanList([]);
      setError(null);
      setMessage(
        unsaved ? `${closing.location.code} rafındaki okutmalar kaydedilmedi; bu rafı yeniden açınca kaldığınız yerden sürer.` : null
      );
    });
  };

  const totalCount = scanList.reduce((acc, item) => acc + item.count, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 pb-24 space-y-4 max-w-md mx-auto font-sans select-none">
      <HardwareHidListener onScan={handleScan} enabled={Boolean(sessionId)} />

      {/* Header Controls */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-2xl">
        <Link href="/mobile" className="p-2 text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="text-center">
          <h1 className="text-xs font-extrabold text-white uppercase tracking-wider">Mobil Stok Sayımı</h1>
          <span className="text-[10px] text-cyan-400 font-mono">
            {draft ? `${draft.countSession.sessionNumber} · Raf ${draft.location.code}` : 'Oturum ve raf seçin'}
          </span>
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

      {sessions.error && (
        <div role="alert" className="bg-rose-950/80 border border-rose-800/60 text-rose-300 p-3 rounded-xl text-xs font-semibold">
          {sessions.error}
        </div>
      )}

      {!sessions.data && !sessions.error && <p className="text-xs text-slate-500 text-center py-6">Yükleniyor...</p>}

      {sessions.data && running.length === 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <h2 className="text-sm font-bold text-white">Devam eden sayım yok</h2>
          <p className="text-xs text-slate-400">
            Okutmalar bir sayım oturumuna işlenir. Masaüstündeki Sayım ekranından yeni sayım başlatın.
          </p>
          <Link href="/counts" className="inline-block bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold px-4 py-2 rounded-xl">
            Sayım ekranına git
          </Link>
        </div>
      )}

      {running.length > 0 && !draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (shelfInput.trim()) openShelf(shelfInput.trim());
          }}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
        >
          <label className="block space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-400">Sayım oturumu</span>
            <select
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 text-white text-sm p-3 rounded-xl"
            >
              <option value="">Oturum seçin</option>
              {running.map((s) => (
                <option key={s.id} value={s.id}>{`${s.sessionNumber} · ${s.warehouse.name}`}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-400">Raf</span>
            <input
              value={shelfInput}
              onChange={(e) => setShelfInput(e.target.value)}
              placeholder="Raf barkodu ya da raf kodu"
              className="w-full bg-slate-950 border border-slate-700 text-white font-mono text-sm p-3 rounded-xl focus:outline-none focus:border-cyan-500"
            />
          </label>
          <button
            type="submit"
            disabled={!sessionId || !shelfInput.trim()}
            className="w-full bg-cyan-700 hover:bg-cyan-600 text-white font-bold text-xs p-3 rounded-xl disabled:opacity-40"
          >
            Rafı Aç
          </button>
          <p className="text-[11px] text-slate-500">Raf açıldıktan sonra ürün barkodlarını okutun.</p>
        </form>
      )}

      {draft && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-bold text-white">
            <MapPin className="w-4 h-4 text-cyan-400" />
            Raf <span className="font-mono text-cyan-300">{draft.location.code}</span>
          </span>
          <button
            type="button"
            onClick={handleChangeShelf}
            className="text-[11px] font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg"
          >
            Rafı Değiştir
          </button>
        </div>
      )}

      {/* Camera Viewfinder */}
      {sessionId && running.length > 0 && <CameraScanner onScan={handleScan} scannerMode="COUNT" />}

      {draft && (
        <>
          {/* Main Counter Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xl">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Okutulan Kalem Sayısı</span>
              <span className="text-2xl font-black text-white">{scanList.length} Çeşit</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Toplam Adet</span>
              <span className="text-3xl font-black text-cyan-400">{isBlindCount ? '***' : totalCount}</span>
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
              onClick={handleSave}
              disabled={scanList.length === 0}
              className="flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl text-xs font-bold transition-all disabled:opacity-40 shadow-lg"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Rafı Kaydet</span>
            </button>
          </div>
        </>
      )}

      {/* Toasts */}
      {message && (
        <div className="bg-emerald-950/80 border border-emerald-800/60 text-emerald-300 p-3 rounded-xl text-xs text-center font-semibold animate-fade-in">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="bg-rose-950/80 border border-rose-800/60 text-rose-300 p-3 rounded-xl text-xs text-center font-semibold flex items-center justify-center gap-2 animate-fade-in">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {draft && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Son Okutulanlar</h3>
          {scanList.length === 0 ? (
            <p className="text-xs text-slate-600 italic py-2 text-center">Barkod okutulmayı bekliyor...</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {scanList.map((item) => (
                <div key={item.barcode} className="flex items-center justify-between bg-slate-950 border border-slate-800/80 px-3 py-2 rounded-xl text-xs">
                  <span className="font-mono text-cyan-400">{item.barcode}</span>
                  <span className="font-bold text-white bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                    {isBlindCount ? 'Okutuldu' : `${item.count} Adet`}
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-500 pt-1">
            Kaydedilen okutmalar sayımın bu raftaki sayılan miktarına eklenir.
          </p>
        </div>
      )}

      <MobileBottomNavigation />
    </div>
  );
}

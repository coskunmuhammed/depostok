'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  ArrowLeft, 
  ArrowRightLeft, 
  MapPin, 
  Scan, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Layers, 
  PackageCheck,
  RefreshCw
} from 'lucide-react';
import { MobileBottomNavigation } from '@/components/ui/MobileBottomNavigation';
import { api, newRequestKey } from '@/lib/client/api';

interface TransferResult {
  movementNumber: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  sourceShelf: string;
  sourceWarehouse: string;
  targetShelf: string;
  targetWarehouse: string;
}

export default function MobileTransferPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Form State
  const [sourceRack, setSourceRack] = useState('');
  const [barcode, setBarcode] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [targetRack, setTargetRack] = useState('');
  // Made when the transfer is filled in and kept while it is retried, so a resent confirm moves the stock once.
  const [requestKey, setRequestKey] = useState('');

  // Status & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleNextStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceRack.trim()) {
      setErrorMsg('Lütfen kaynak raf kodunu girin veya okutun.');
      return;
    }
    setErrorMsg('');
    setStep(2);
  };

  const handleNextStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcode.trim()) {
      setErrorMsg('Lütfen ürün veya varyant barkodunu girin.');
      return;
    }
    if (quantity <= 0) {
      setErrorMsg('Miktar 1 veya daha büyük olmalıdır.');
      return;
    }
    setErrorMsg('');
    setRequestKey(newRequestKey('MTRF'));
    setStep(3);
  };

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRack.trim()) {
      setErrorMsg('Lütfen hedef raf kodunu girin.');
      return;
    }

    if (sourceRack.trim().toUpperCase() === targetRack.trim().toUpperCase()) {
      setErrorMsg('Kaynak raf ile hedef raf aynı olamaz.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const done = await api<TransferResult>('/api/v1/mobile/transfer', {
        method: 'POST',
        body: JSON.stringify({
          barcode: barcode.trim(),
          quantity: Number(quantity),
          sourceShelf: sourceRack.trim(),
          targetShelf: targetRack.trim(),
          idempotencyKey: requestKey,
        }),
      });

      setSuccessMsg(
        `${done.movementNumber}: ${done.productName} (${done.color} - ${done.size}) ${done.quantity} adet ` +
          `${done.sourceShelf} (${done.sourceWarehouse}) rafından ${done.targetShelf} (${done.targetWarehouse}) rafına taşındı.`
      );
      setStep(4);
    } catch (err: any) {
      setErrorMsg(err.message || 'Transfer sırasında bir hata oluştu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setStep(1);
    setSourceRack('');
    setBarcode('');
    setQuantity(1);
    setTargetRack('');
    setRequestKey('');
    setSuccessMsg('');
    setErrorMsg('');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 pb-24 max-w-lg mx-auto font-sans select-none">
      {/* Mobile Top Bar */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-2xl mb-4 shadow-lg">
        <Link href="/mobile" className="p-2 text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-5 h-5 text-indigo-400" />
          <h1 className="text-sm font-black tracking-wider text-white uppercase">SERİ RAF TRANSFERİ</h1>
        </div>
        <button onClick={resetForm} className="p-2 text-slate-400 hover:text-white" title="Formu Sıfırla">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Progress Steps Header */}
      <div className="flex items-center justify-between px-2 mb-6 text-[11px] font-bold">
        <div className={`flex items-center gap-1.5 ${step >= 1 ? 'text-indigo-400' : 'text-slate-600'}`}>
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 1 ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>1</div>
          <span>Kaynak Raf</span>
        </div>
        <div className="h-0.5 flex-1 bg-slate-800 mx-2" />
        <div className={`flex items-center gap-1.5 ${step >= 2 ? 'text-indigo-400' : 'text-slate-600'}`}>
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 2 ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>2</div>
          <span>Ürün</span>
        </div>
        <div className="h-0.5 flex-1 bg-slate-800 mx-2" />
        <div className={`flex items-center gap-1.5 ${step >= 3 ? 'text-indigo-400' : 'text-slate-600'}`}>
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 3 ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>3</div>
          <span>Hedef Raf</span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-300 text-xs font-semibold flex items-center gap-2 mb-4 animate-fade-in">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: Kaynak Raf */}
      {step === 1 && (
        <form onSubmit={handleNextStep1} className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4 shadow-xl">
          <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs">
            <MapPin className="w-4 h-4" />
            <span>ADIM 1: KAYNAK RAF BARKODUNU OKUTUN</span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">Kaynak Raf Kodu (Örn: A-02-01)</label>
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={sourceRack}
                onChange={(e) => setSourceRack(e.target.value)}
                placeholder="Raf barkodunu okutun veya yazın..."
                className="w-full bg-slate-950 border border-slate-700 text-white font-mono text-sm p-3.5 rounded-xl focus:outline-none focus:border-indigo-500"
              />
              <Scan className="w-5 h-5 text-indigo-400 absolute right-3.5 top-3.5 pointer-events-none" />
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs p-3.5 rounded-xl shadow-lg transition-all active:scale-98 cursor-pointer"
          >
            Sonraki Adım: Ürün Okut →
          </button>
        </form>
      )}

      {/* STEP 2: Ürün Barkodu & Miktar */}
      {step === 2 && (
        <form onSubmit={handleNextStep2} className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4 shadow-xl">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-indigo-400 font-bold">
              <Scan className="w-4 h-4" />
              <span>ADIM 2: ÜRÜN BARKODU VE MİKTAR</span>
            </div>
            <span className="text-[10px] font-mono bg-slate-800 px-2 py-0.5 rounded text-indigo-300">
              Kaynak: {sourceRack}
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">Ürün / Beden Barkodu (SKU / EAN)</label>
            <input
              type="text"
              autoFocus
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Ürün barkodunu okutun..."
              className="w-full bg-slate-950 border border-slate-700 text-white font-mono text-sm p-3.5 rounded-xl focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">Transfer Adedi</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-12 h-12 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-lg flex items-center justify-center border border-slate-700"
              >
                -
              </button>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                className="flex-1 bg-slate-950 border border-slate-700 text-center text-white font-bold font-mono text-lg p-2.5 rounded-xl focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                className="w-12 h-12 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-lg flex items-center justify-center border border-slate-700"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-1/3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs p-3.5 rounded-xl transition-colors"
            >
              ← Geri
            </button>
            <button
              type="submit"
              className="w-2/3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs p-3.5 rounded-xl shadow-lg transition-all active:scale-98 cursor-pointer"
            >
              Hedef Raf Okut →
            </button>
          </div>
        </form>
      )}

      {/* STEP 3: Hedef Raf */}
      {step === 3 && (
        <form onSubmit={handleExecuteTransfer} className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4 shadow-xl">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-indigo-400 font-bold">
              <MapPin className="w-4 h-4" />
              <span>ADIM 3: HEDEF RAF BARKODUNU OKUTUN</span>
            </div>
          </div>

          <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Kaynak Raf:</span>
              <span className="font-mono text-indigo-300 font-bold">{sourceRack}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Barkod & Miktar:</span>
              <span className="font-mono text-white font-bold">{barcode} ({quantity} Adet)</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">Hedef Raf Kodu (Örn: B-01-04)</label>
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={targetRack}
                onChange={(e) => setTargetRack(e.target.value)}
                placeholder="Hedef raf okutun..."
                className="w-full bg-slate-950 border border-slate-700 text-white font-mono text-sm p-3.5 rounded-xl focus:outline-none focus:border-indigo-500"
              />
              <Scan className="w-5 h-5 text-indigo-400 absolute right-3.5 top-3.5 pointer-events-none" />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-1/3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs p-3.5 rounded-xl transition-colors"
            >
              ← Geri
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-2/3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs p-3.5 rounded-xl shadow-lg transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Transferi Onayla & Bitir'}
            </button>
          </div>
        </form>
      )}

      {/* STEP 4: Transfer Tamamlandı */}
      {step === 4 && (
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl text-center space-y-4 shadow-xl">
          <div className="w-16 h-16 rounded-full bg-emerald-950 border border-emerald-700 text-emerald-400 flex items-center justify-center mx-auto shadow-lg">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-base font-bold text-white">TRANSFER TAMAMLANDI!</h2>
            <p className="text-xs text-emerald-400 mt-1">{successMsg}</p>
          </div>

          <button
            onClick={resetForm}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs p-3.5 rounded-xl shadow-lg transition-all cursor-pointer"
          >
            Yeni Transfer Başlat
          </button>
        </div>
      )}

      <MobileBottomNavigation />
    </div>
  );
}

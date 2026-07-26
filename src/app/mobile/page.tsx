'use client';

import React from 'react';
import Link from 'next/link';
import { Scan, PackagePlus, ArrowRightLeft, ClipboardCheck, Printer, Smartphone } from 'lucide-react';

export default function MobileTerminalHubPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 space-y-6 max-w-md mx-auto">
      {/* Mobile Top Bar */}
      <div className="flex justify-between items-center bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-lg">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-white tracking-wide">MOBİL DEPO TERMİNALİ</h1>
            <p className="text-[10px] text-slate-400 font-mono">DİDİM KIYI EXPORT • PWA v1.0</p>
          </div>
        </div>
      </div>

      {/* Main Action Grid */}
      <div className="grid grid-cols-2 gap-4">
        <Link
          href="/mobile/lookup"
          className="bg-slate-900 hover:bg-slate-850 border border-slate-800 p-5 rounded-2xl shadow-lg flex flex-col justify-between items-start space-y-4 hover:border-cyan-500/50 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center group-hover:scale-110 transition-transform">
            <Scan className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-white">Ürün Sorgulama</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">Barkod okut, stok ve raf yerini anında gör</p>
          </div>
        </Link>

        <Link
          href="/mobile/receipt"
          className="bg-slate-900 hover:bg-slate-850 border border-slate-800 p-5 rounded-2xl shadow-lg flex flex-col justify-between items-start space-y-4 hover:border-emerald-500/50 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
            <PackagePlus className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-white">Taslak Mal Kabul</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">Mal kabul okutması ve raf seçimi</p>
          </div>
        </Link>

        <Link
          href="/mobile/transfer"
          className="bg-slate-900 hover:bg-slate-850 border border-slate-800 p-5 rounded-2xl shadow-lg flex flex-col justify-between items-start space-y-4 hover:border-blue-500/50 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center group-hover:scale-110 transition-transform">
            <ArrowRightLeft className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-white">Depo Transferi</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">Kaynak/hedef depo arası seri okutma</p>
          </div>
        </Link>

        <Link
          href="/mobile/count"
          className="bg-slate-900 hover:bg-slate-850 border border-slate-800 p-5 rounded-2xl shadow-lg flex flex-col justify-between items-start space-y-4 hover:border-amber-500/50 transition-all group"
        >
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xs font-bold text-white">Hızlı Stok Sayımı</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">Tam ekran seri sayım ve geri alma</p>
          </div>
        </Link>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Layers, Truck, Settings } from 'lucide-react';

export function PoweredByAvenqButton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <a
        href="https://avenq.pro"
        target="_blank"
        rel="noopener noreferrer"
        title="Powered by avenq.pro"
        className="w-8 h-8 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/40 flex items-center justify-center text-xs font-bold text-white transition-all shadow-xs group"
      >
        <span className="w-4 h-4 rounded-md bg-gradient-to-tr from-sky-400 via-indigo-500 to-purple-500 flex items-center justify-center text-[9px] font-black text-white shadow-xs group-hover:scale-105 transition-transform">
          N
        </span>
      </a>
    );
  }

  return (
    <a
      href="https://avenq.pro"
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-900/60 hover:bg-slate-800/90 border border-slate-800/90 hover:border-slate-700 text-[11px] text-slate-400 hover:text-slate-200 transition-all shadow-xs group cursor-pointer font-sans"
    >
      <span className="w-4 h-4 rounded-full bg-gradient-to-tr from-sky-400 via-indigo-500 to-purple-500 flex items-center justify-center text-[9px] font-black text-white shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
        N
      </span>
      <span className="tracking-wide">
        powered by <strong className="text-white font-semibold tracking-normal">avenq.pro</strong>
      </span>
      <ArrowUpRight className="w-3 h-3 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all flex-shrink-0" />
    </a>
  );
}

export function AvenqFooter() {
  return (
    <footer className="w-full bg-slate-950 text-slate-400 border-t border-slate-900 py-10 px-6 sm:px-8 font-sans selection:bg-sky-500 selection:text-white">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 lg:gap-10">
          {/* Brand Info (2 columns wide) */}
          <div className="lg:col-span-2 space-y-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold tracking-wider text-white uppercase font-sans">
                DİDİM KIYI EXPORT
              </span>
              <PoweredByAvenqButton />
            </div>

            <p className="text-[11px] text-slate-400 max-w-sm leading-relaxed font-sans">
              Depo, stok, barkod ve mağaza operasyon yönetim platformu. Multi-tenant mimari ve real-time veri altyapısı.
            </p>

            <div className="flex items-center gap-2 pt-0.5 text-[11px] font-mono text-slate-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span>didimkiyi.com status: <strong className="text-emerald-400 font-medium">operational</strong></span>
            </div>
          </div>

          {/* Links Grid (3 columns) */}
          <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
            {/* STOK & DEPO MODÜLLERİ */}
            <div className="space-y-2.5">
              <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-sky-400" />
                STOK & DEPO
              </h4>
              <ul className="space-y-1.5 text-[11px] text-slate-300">
                <li><Link href="/stock-control" className="hover:text-white transition-colors">Stok Kontrol Merkezi</Link></li>
                <li><Link href="/goods-receipts" className="hover:text-white transition-colors">Mal Kabul & İrsaliye</Link></li>
                <li><Link href="/transfers" className="hover:text-white transition-colors">Depolar Arası Transfer</Link></li>
                <li><Link href="/products" className="hover:text-white transition-colors">Ürün & Varyant Kataloğu</Link></li>
                <li><Link href="/labels" className="hover:text-white transition-colors">Barkod & Etiket Motoru</Link></li>
                <li><Link href="/mobile" className="hover:text-sky-400 font-semibold text-sky-400 transition-colors">Mobil Terminal</Link></li>
              </ul>
            </div>

            {/* OPERASYON & FİNANS */}
            <div className="space-y-2.5">
              <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono flex items-center gap-1.5">
                <Truck className="w-3 h-3 text-indigo-400" />
                OPERASYON & FİNANS
              </h4>
              <ul className="space-y-1.5 text-[11px] text-slate-300">
                <li><Link href="/purchase-orders" className="hover:text-white transition-colors">Satın Alma Siparişleri</Link></li>
                <li><Link href="/suppliers" className="hover:text-white transition-colors">Tedarikçi Yönetimi</Link></li>
                <li><Link href="/supplier-returns" className="hover:text-white transition-colors">Tedarikçi İadeleri</Link></li>
                <li><Link href="/invoices" className="hover:text-white transition-colors">Fatura Eşleştirme</Link></li>
                <li><Link href="/counts" className="hover:text-white transition-colors">Sayım Seansları</Link></li>
                <li><Link href="/reports" className="hover:text-white transition-colors">Raporlar & Analizler</Link></li>
              </ul>
            </div>

            {/* YÖNETİM & DESTEK */}
            <div className="space-y-2.5">
              <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono flex items-center gap-1.5">
                <Settings className="w-3 h-3 text-purple-400" />
                YÖNETİM & DESTEK
              </h4>
              <ul className="space-y-1.5 text-[11px] text-slate-300">
                <li><Link href="/users" className="hover:text-white transition-colors">Kullanıcılar & Rol Yetkileri</Link></li>
                <li><Link href="/settings" className="hover:text-white transition-colors">Sistem Ayarları</Link></li>
                <li><Link href="/notifications" className="hover:text-white hover:underline transition-colors">Sistem Bildirimleri</Link></li>
                <li><Link href="/audit-logs" className="hover:text-white transition-colors">Denetim Günlükleri</Link></li>
                <li>
                  <a href="mailto:support@didimkiyi.com" className="hover:text-white transition-colors flex items-center gap-1">
                    E-Posta Destek <span className="text-slate-500 text-[10px]">support@didimkiyi.com</span>
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Credits Line */}
        <div className="border-t border-slate-900/80 pt-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] font-mono text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            <span>© 2026 Didim Kıyı Export. Tüm hakları saklıdır.</span>
            <Link href="/settings" className="hover:text-slate-300 transition-colors">Gizlilik</Link>
            <Link href="/settings" className="hover:text-slate-300 transition-colors">Koşullar</Link>
          </div>

          <div className="flex items-center gap-1.5">
            <span>Enterprise Infrastructure by</span>
            <a href="https://avenq.pro" target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-white font-medium flex items-center gap-0.5 hover:underline">
              avenq.pro <ArrowUpRight className="w-3 h-3 text-sky-400 inline" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Scan, 
  PackagePlus, 
  ArrowRightLeft, 
  ClipboardCheck, 
  Printer, 
  Smartphone, 
  MapPin, 
  FileEdit, 
  RefreshCw, 
  Wifi, 
  WifiOff, 
  Clock,
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import { MobileBottomNavigation } from '@/components/ui/MobileBottomNavigation';
import { formatDate } from '@/lib/formatters';

export default function MobileTerminalHubPage() {
  const [isOnline, setIsOnline] = useState(true);
  const [lastSync, setLastSync] = useState(new Date());

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const MOBILE_CARDS = [
    {
      title: 'Ürün Sorgula',
      description: 'Barkod okut, stok ve raf yerini anında gör',
      href: '/mobile/lookup',
      icon: Scan,
      color: 'from-sky-600 to-blue-600',
    },
    {
      title: 'Mal Kabul',
      description: 'Gelen irsaliye okutması ve sağlam/hasarlı ayrımı',
      href: '/mobile/receive',
      icon: PackagePlus,
      color: 'from-emerald-600 to-teal-600',
    },
    {
      title: 'Transfer',
      description: 'Kaynak / hedef raf ve depo arası seri transfer',
      href: '/mobile/transfer',
      icon: ArrowRightLeft,
      color: 'from-indigo-600 to-purple-600',
    },
    {
      title: 'Sayım',
      description: 'Tam ekran seri barkod okutma & kör sayım',
      href: '/mobile/count',
      icon: ClipboardCheck,
      color: 'from-amber-600 to-orange-600',
    },
    {
      title: 'Etiket Basımı',
      description: 'Termal etiket basımı ve yazıcı kalibrasyonu',
      href: '/labels',
      icon: Printer,
      color: 'from-slate-700 to-slate-900',
    },
    {
      title: 'Raf Sorgula',
      description: 'Raf kodundaki tüm ürünleri listele',
      href: '/mobile/lookup?mode=rack',
      icon: MapPin,
      color: 'from-cyan-600 to-sky-700',
    },
    {
      title: 'Bekleyen Taslaklar',
      description: 'Çevrimdışı yapılan ve senkronizasyon bekleyen işler',
      href: '/mobile/drafts',
      icon: FileEdit,
      color: 'from-purple-700 to-indigo-900',
    },
    {
      title: 'Senkronizasyon',
      description: 'Verileri sunucu ile manuel eşitle',
      href: '#sync',
      icon: RefreshCw,
      color: 'from-slate-800 to-slate-950',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 pb-24 max-w-lg mx-auto font-sans select-none">
      {/* Offline & Sync Header Bar (Section 17) */}
      <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl shadow-xl flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xs font-black tracking-wider text-white uppercase">DİDİM EL TERMİNALİ</h1>
            <p className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
              <Clock className="w-3 h-3 text-sky-400" /> Son eşitleme: {formatDate(lastSync, true)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
              isOnline ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800' : 'bg-rose-950/80 text-rose-400 border-rose-800'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{isOnline ? 'ÇEVRİMİÇİ' : 'ÇEVRİMDIŞI'}</span>
          </div>
        </div>
      </div>

      {/* Main Grid of Touchable Menu Cards */}
      <div className="grid grid-cols-2 gap-3.5">
        {MOBILE_CARDS.map((card, idx) => {
          const Icon = card.icon;
          return (
            <Link
              key={idx}
              href={card.href}
              className="bg-slate-900 hover:bg-slate-800 border border-slate-800/90 active:scale-98 transition-all p-4 rounded-2xl flex flex-col justify-between space-y-3 shadow-lg group cursor-pointer min-h-[110px]"
            >
              <div className="flex items-center justify-between">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${card.color} text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform`}>
                  <Icon className="w-5 h-5" />
                </div>
                <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-white transition-colors" />
              </div>

              <div>
                <h2 className="text-xs font-bold text-white tracking-wide">{card.title}</h2>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{card.description}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Mobile Navigation Bar */}
      <MobileBottomNavigation />
    </div>
  );
}

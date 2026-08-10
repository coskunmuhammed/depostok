'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Scan, FileText, Bell, User, Layers } from 'lucide-react';
import { clsx } from 'clsx';

export function MobileBottomNavigation() {
  const pathname = usePathname();

  const NAV_ITEMS = [
    { label: 'Ana Sayfa', href: '/', icon: Home },
    { label: 'Stok', href: '/stock-control', icon: Layers },
    { label: 'Tara / Terminal', href: '/mobile', icon: Scan, isPrimary: true },
    { label: 'Raporlar', href: '/reports', icon: FileText },
    { label: 'Bildirimler', href: '/notifications', icon: Bell },
  ];

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800 text-white shadow-2xl px-2 py-1.5 flex items-center justify-around">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href;

        if (item.isPrimary) {
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center justify-center -mt-5"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-sky-600 to-indigo-600 border-2 border-slate-900 text-white flex items-center justify-center shadow-lg shadow-sky-600/40 active:scale-95 transition-transform">
                <Icon className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold text-sky-400 mt-1">{item.label}</span>
            </Link>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            className={clsx(
              'flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors min-w-[56px] min-h-[44px]',
              isActive ? 'text-white font-bold' : 'text-slate-400 hover:text-slate-200'
            )}
          >
            <Icon className="w-5 h-5" />
            <span className="text-[10px] font-semibold mt-1">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

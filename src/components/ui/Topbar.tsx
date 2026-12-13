'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Search, 
  Bell, 
  Plus, 
  Smartphone, 
  Menu, 
  User, 
  LogOut, 
  Wifi, 
  WifiOff, 
  RefreshCw, 
  Warehouse,
  Zap,
  ChevronDown
} from 'lucide-react';
import { clsx } from 'clsx';
import { ROLE_LABELS } from '@/lib/permission-labels';
import { labelFor } from '@/lib/status-labels';

interface TopbarProps {
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
  onOpenNotifications: () => void;
  userEmail?: string;
  roles?: string[];
  tenantId?: string;
  isSidebarCollapsed?: boolean;
}

export function Topbar({
  onOpenMobileMenu,
  onOpenCommandPalette,
  onOpenNotifications,
  userEmail = 'admin@didimkiyi.com',
  roles = ['ADMIN'],
  tenantId = 'DIDIM-001',
  isSidebarCollapsed = false,
}: TopbarProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);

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

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 shadow-xs px-4 flex items-center justify-between gap-4">
      {/* Left section: Mobile menu toggle + Global Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Global Search Button */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="w-full max-w-md bg-slate-100/80 hover:bg-slate-100 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center justify-between text-xs text-slate-500 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400" />
            <span className="font-medium">Ürün, SKU, barkod, sipariş arayın...</span>
          </div>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 bg-white border border-slate-300 text-[10px] font-mono font-bold text-slate-600 px-1.5 py-0.5 rounded shadow-2xs">
            Ctrl + K
          </kbd>
        </button>
      </div>

      {/* Right section: Actions, Status badges & User Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Quick Action Menu Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsQuickMenuOpen(!isQuickMenuOpen)}
            className="hidden sm:inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Hızlı İşlem</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {isQuickMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-30 p-1 text-xs space-y-0.5 animate-fade-in">
              <Link
                href="/products?action=new"
                onClick={() => setIsQuickMenuOpen(false)}
                className="block px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-800 font-medium"
              >
                + Yeni Ürün Tanımla
              </Link>
              <Link
                href="/goods-receipts?action=new"
                onClick={() => setIsQuickMenuOpen(false)}
                className="block px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-800 font-medium"
              >
                + Mal Kabul Başlat
              </Link>
              <Link
                href="/transfers?action=new"
                onClick={() => setIsQuickMenuOpen(false)}
                className="block px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-800 font-medium"
              >
                + Transfer Oluştur
              </Link>
              <Link
                href="/counts?action=new"
                onClick={() => setIsQuickMenuOpen(false)}
                className="block px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-800 font-medium"
              >
                + Stok Sayımı Başlat
              </Link>
              <Link
                href="/purchase-orders?action=new"
                onClick={() => setIsQuickMenuOpen(false)}
                className="block px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-800 font-medium"
              >
                + Satın Alma Siparişi
              </Link>
            </div>
          )}
        </div>

        {/* Online / Offline Status Badge */}
        <div
          title={isOnline ? 'Sistem Çevrimiçi' : 'Sistem Çevrimdışı'}
          className={clsx(
            'hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold',
            isOnline ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
          )}
        >
          {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span>{isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}</span>
        </div>

        {/* Sync Status Badge */}
        <div className="hidden lg:flex items-center gap-1 text-[11px] text-slate-500 font-medium bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
          <RefreshCw className="w-3 h-3 text-slate-400" />
          <span>Eşitlendi</span>
        </div>

        {/* Mobile Terminal Button */}
        <Link
          href="/mobile"
          title="El Terminali Modülüne Geç"
          className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
        >
          <Smartphone className="w-4 h-4 text-sky-600" />
          <span className="hidden sm:inline">El Terminali</span>
        </Link>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
        </button>

        {/* User Profile Menu */}
        <div className="relative border-l border-slate-200 pl-2 sm:pl-3">
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center border border-slate-200">
              {userEmail[0].toUpperCase()}
            </div>
            <div className="text-left hidden xl:block">
              <div className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[130px]">{userEmail}</div>
              <div className="text-[10px] text-slate-500">{roles.map((r) => labelFor(ROLE_LABELS, r)).join(', ')}</div>
            </div>
          </button>

          {isUserMenuOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-lg z-30 p-2 text-xs space-y-1 animate-fade-in">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="font-bold text-slate-900">{userEmail}</div>
                <div className="text-[10px] text-slate-500">Mağaza kodu: {tenantId}</div>
              </div>
              <Link
                href="/change-password"
                onClick={() => setIsUserMenuOpen(false)}
                className="block px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-700 font-medium"
              >
                Şifre Değiştir
              </Link>
              <form action="/api/auth/logout" method="POST">
                <button
                  type="submit"
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-rose-50 text-rose-700 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Çıkış Yap</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

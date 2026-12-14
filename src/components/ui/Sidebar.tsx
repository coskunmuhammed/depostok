'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  Package, 
  Barcode, 
  Layers, 
  Truck, 
  ArrowLeftRight, 
  FileCheck, 
  ShoppingCart, 
  Users, 
  RotateCcw, 
  Receipt, 
  BarChart3, 
  Bell, 
  UserCog, 
  Settings, 
  Smartphone, 
  ChevronLeft, 
  ChevronRight, 
  Building2, 
  Warehouse,
  ChevronDown,
  Store,
  Calculator,
  X,
  ShieldCheck,
  Upload,
  FileText,
  Contact,
  Tag,
  Gift,
  Printer
} from 'lucide-react';
import { clsx } from 'clsx';
import { PermissionGuard } from './PermissionGuard';
import { PoweredByAvenqButton } from './AvenqFooter';

export interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  tenantName?: string;
  roles?: string[];
}

export function Sidebar({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  tenantName = 'Didim Kıyı Export',
  roles = ['ADMIN'],
}: SidebarProps) {
  const pathname = usePathname();
  const [selectedWarehouse, setSelectedWarehouse] = useState('DIDIM-MAIN');

  const MENU_ITEMS = [
    { label: 'Genel Bakış', href: '/', icon: LayoutDashboard, permission: undefined },
    { label: 'Kasa (POS Terminali)', href: '/pos', icon: Store, isHighlight: true, permission: 'RETAIL_POS_ACCESS' },
    { label: 'Kasa Paneli', href: '/pos/dashboard', icon: Calculator, permission: 'RETAIL_REGISTER_VIEW' },
    { label: 'Yazar Kasa', href: '/fiscal', icon: Printer, permission: 'RETAIL_REGISTER_VIEW' },
    { label: 'Satış Geçmişi', href: '/sales', icon: Receipt, permission: 'RETAIL_SALE_VIEW' },
    { label: 'Gün Sonu Raporu', href: '/pos/z-report', icon: FileText, permission: 'RETAIL_CLOSE_REPORT_VIEW' },
    { label: 'Müşteriler', href: '/customers', icon: Contact, permission: 'RETAIL_CUSTOMER_VIEW' },
    { label: 'Fiyat Listeleri', href: '/price-lists', icon: Tag, permission: 'PRICE_LIST_VIEW' },
    { label: 'Hediye Kartları', href: '/gift-cards', icon: Gift, permission: 'GIFT_CARD_ISSUE' },
    { label: 'Ürünler', href: '/products', icon: Package, permission: 'PRODUCT_VIEW' },
    { label: 'İçe Aktarma', href: '/import', icon: Upload, permission: 'PRODUCT_CREATE' },
    { label: 'Barkod ve Etiket', href: '/labels', icon: Barcode, permission: 'LABEL_PRINT' },
    { label: 'Stok', href: '/stock-control', icon: Layers, permission: 'STOCK_VIEW' },
    { label: 'Mal Kabul', href: '/goods-receipts', icon: Truck, permission: 'STOCK_RECEIVE' },
    { label: 'Transferler', href: '/transfers', icon: ArrowLeftRight, permission: 'STOCK_TRANSFER' },
    { label: 'Sayım', href: '/counts', icon: FileCheck, permission: 'COUNT_SCAN' },
    { label: 'Satın Alma', href: '/purchase-orders', icon: ShoppingCart, permission: 'PURCHASE_ORDER_VIEW' },
    { label: 'Tedarikçiler', href: '/suppliers', icon: Users, permission: 'SUPPLIER_MANAGE' },
    { label: 'Tedarikçi İadeleri', href: '/supplier-returns', icon: RotateCcw, permission: 'SUPPLIER_RETURN_MANAGE' },
    { label: 'Faturalar', href: '/invoices', icon: Receipt, permission: ['INVOICE_MATCH_MANAGE', 'INVOICE_APPROVE'] },
    { label: 'Raporlar', href: '/reports', icon: BarChart3, permission: 'REPORT_VIEW' },
    { label: 'Bildirimler', href: '/notifications', icon: Bell, permission: undefined },
    { label: 'Kullanıcılar', href: '/users', icon: UserCog, permission: 'USER_VIEW' },
    { label: 'Ayarlar', href: '/settings', icon: Settings, permission: 'SETTINGS_MANAGE' },
    { label: 'Mobil Terminal', href: '/mobile', icon: Smartphone, isHighlight: true, permission: undefined },
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 border-r border-slate-800 select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-md shadow-sky-600/30">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <h2 className="text-xs font-black tracking-wider text-white truncate uppercase">
                {tenantName}
              </h2>
              <p className="text-[10px] text-sky-400 font-semibold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Depo & Stok Platformu
              </p>
            </div>
          )}
        </div>

        {/* Mobile Close */}
        <button
          onClick={onCloseMobile}
          className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Warehouse Selector */}
      {!isCollapsed && (
        <div className="p-3 border-b border-slate-800/80 bg-slate-950/40">
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/80 text-xs">
            <Warehouse className="w-4 h-4 text-sky-400 flex-shrink-0" />
            <select
              value={selectedWarehouse}
              onChange={(e) => setSelectedWarehouse(e.target.value)}
              className="bg-transparent text-slate-200 font-semibold text-xs focus:outline-none w-full cursor-pointer"
            >
              <option value="DIDIM-MAIN" className="bg-slate-900 text-white">Didim Ana Depo</option>
              <option value="DIDIM-STORE" className="bg-slate-900 text-white">Didim Mağaza</option>
              <option value="DIDIM-OUTLET" className="bg-slate-900 text-white">Didim Outlet</option>
            </select>
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-1 no-scrollbar">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          // A page with its own menu entry, such as /pos/z-report, does not also light up its parent's.
          const isActive =
            pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(item.href) && !MENU_ITEMS.some((other) => other.href === pathname));

          return (
            <PermissionGuard key={item.href} permission={item.permission as any} roles={roles}>
              <Link
                href={item.href}
                onClick={onCloseMobile}
                title={isCollapsed ? item.label : undefined}
                className={clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group cursor-pointer',
                  isActive
                    ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-md shadow-sky-600/20 font-bold'
                    : item.isHighlight
                    ? 'bg-slate-800 text-sky-400 hover:bg-slate-700 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                )}
              >
                <Icon
                  className={clsx(
                    'w-4 h-4 flex-shrink-0 transition-transform group-hover:scale-110',
                    isActive ? 'text-white' : item.isHighlight ? 'text-sky-400' : 'text-slate-400 group-hover:text-slate-200'
                  )}
                />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            </PermissionGuard>
          );
        })}
      </div>

      {/* Collapse Toggle & Powered by AVENQ Footer (Desktop only) */}
      <div className="hidden md:flex p-3 border-t border-slate-800 items-center justify-between gap-2">
        {!isCollapsed && <PoweredByAvenqButton />}
        {isCollapsed && <PoweredByAvenqButton compact />}
        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer flex-shrink-0"
          title={isCollapsed ? 'Menüyü Genişlet' : 'Menüyü Daralt'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={clsx(
          'hidden md:block fixed left-0 top-0 bottom-0 z-30 transition-all duration-300',
          isCollapsed ? 'w-16' : 'w-64'
        )}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative w-64 max-w-full z-10 animate-fade-in">
            {SidebarContent}
          </div>
        </div>
      )}
    </>
  );
}

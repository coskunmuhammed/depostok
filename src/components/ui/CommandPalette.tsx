'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Search, 
  Package, 
  Barcode, 
  Truck, 
  FileCheck, 
  FilePlus, 
  Smartphone, 
  Printer, 
  Layers, 
  Building2, 
  X,
  Zap,
  ArrowRight,
  Loader2
} from 'lucide-react';
import { clsx } from 'clsx';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SearchResultItem {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  linkHref: string;
  icon?: React.ElementType;
}

const STATIC_COMMANDS: SearchResultItem[] = [
  {
    id: 'cmd-new-product',
    category: 'Hızlı İşlem',
    title: 'Yeni Ürün Oluştur',
    subtitle: 'Sisteme yeni ürün ve varyant tanımla',
    linkHref: '/products?action=new',
    icon: Package,
  },
  {
    id: 'cmd-scan-barcode',
    category: 'Hızlı İşlem',
    title: 'Barkod Okut / Sorgula',
    subtitle: 'Barkod veya SKU ile hızlı stok araması yap',
    linkHref: '/stock-control?focus=search',
    icon: Barcode,
  },
  {
    id: 'cmd-goods-receipt',
    category: 'Hızlı İşlem',
    title: 'Mal Kabul Başlat',
    subtitle: 'Tedarikçiden gelen ürünlerin mal kabulünü yap',
    linkHref: '/goods-receipts?action=new',
    icon: Truck,
  },
  {
    id: 'cmd-transfer',
    category: 'Hızlı İşlem',
    title: 'Transfer Oluştur',
    subtitle: 'Depolar arası veya raflar arası transfer yap',
    linkHref: '/transfers?action=new',
    icon: Layers,
  },
  {
    id: 'cmd-count',
    category: 'Hızlı İşlem',
    title: 'Stok Sayımı Başlat',
    subtitle: 'Yeni bir stok sayım oturumu aç',
    linkHref: '/counts?action=new',
    icon: FileCheck,
  },
  {
    id: 'cmd-po',
    category: 'Hızlı İşlem',
    title: 'Satın Alma Siparişi Oluştur',
    subtitle: 'Tedarikçiye yeni sipariş geç',
    linkHref: '/purchase-orders?action=new',
    icon: FilePlus,
  },
  {
    id: 'cmd-label',
    category: 'Hızlı İşlem',
    title: 'Etiket Basımı',
    subtitle: 'Termal yazıcı etiket basım ekranı',
    linkHref: '/labels',
    icon: Printer,
  },
  {
    id: 'cmd-mobile',
    category: 'Hızlı İşlem',
    title: 'Mobil Terminali Aç',
    subtitle: 'Android el terminali modülüne geç',
    linkHref: '/mobile',
    icon: Smartphone,
  },
];

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Debounced API Search with AbortController
  useEffect(() => {
    if (!query || query.trim().length < 2) {
      setSearchResults([]);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const handler = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setSearchResults(data.data);
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Search API error:', err);
        }
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(handler);
      controller.abort();
    };
  }, [query]);

  if (!isOpen) return null;

  const combinedItems: SearchResultItem[] = query.trim().length >= 2
    ? searchResults
    : STATIC_COMMANDS;

  const handleSelect = (item: SearchResultItem) => {
    router.push(item.linkHref);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, combinedItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + combinedItems.length) % Math.max(1, combinedItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (combinedItems[selectedIndex]) {
        handleSelect(combinedItems[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 flex flex-col">
        {/* Search Input */}
        <div className="p-3 border-b border-slate-200 flex items-center gap-3 bg-slate-50/70">
          {isLoading ? (
            <Loader2 className="w-5 h-5 text-slate-400 animate-spin ml-2" />
          ) : (
            <Search className="w-5 h-5 text-slate-400 ml-2" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            autoFocus
            placeholder="Ürün, SKU, barkod, sipariş # arayın veya komut çalıştırın..."
            className="flex-1 text-sm font-medium bg-transparent text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          <span className="text-[10px] font-mono font-bold bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded border border-slate-300">
            ESC
          </span>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 divide-y divide-slate-100">
          {combinedItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              "{query}" için eşleşen veritabanı kaydı veya komut bulunamadı.
            </div>
          ) : (
            combinedItems.map((item, index) => {
              const Icon = item.icon || Zap;
              const isSelected = index === selectedIndex;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={clsx(
                    'w-full flex items-center justify-between p-3 rounded-xl text-left transition-colors cursor-pointer',
                    isSelected ? 'bg-slate-900 text-white shadow-sm' : 'hover:bg-slate-100 text-slate-800'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={clsx(
                        'w-8 h-8 rounded-lg flex items-center justify-center border',
                        isSelected ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-100 border-slate-200 text-slate-600'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{item.title}</span>
                        <span
                          className={clsx(
                            'text-[9px] font-bold px-1.5 py-0.2 rounded border uppercase',
                            isSelected ? 'bg-slate-800 text-sky-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
                          )}
                        >
                          {item.category}
                        </span>
                      </div>
                      {item.subtitle && (
                        <div className={clsx('text-[11px] mt-0.5', isSelected ? 'text-slate-300' : 'text-slate-500')}>
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <ArrowRight className={clsx('w-4 h-4', isSelected ? 'text-white' : 'text-slate-300')} />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span className="flex items-center gap-2">
            <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-300 text-slate-700 font-bold">↑↓</span> Gezin
            <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-300 text-slate-700 font-bold ml-2">↵</span> Seç
          </span>
          <span className="font-semibold text-slate-600">PostgreSQL Live Global Search</span>
        </div>
      </div>
    </div>
  );
}

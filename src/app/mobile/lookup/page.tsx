'use client';

import React, { useState } from 'react';
import CameraScanner from '@/components/scanner/CameraScanner';
import HardwareHidListener from '@/components/scanner/HardwareHidListener';
import { Search, Package, MapPin, Tag, ArrowLeft, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { MobileBottomNavigation } from '@/components/ui/MobileBottomNavigation';

export default function MobileLookupPage() {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const fetchBarcodeDetails = async (code: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/mobile/lookup?barcode=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ürün bulunamadı.');
      }
      setResult(data.data);
    } catch (err: any) {
      setError(err.message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (barcodeInput.trim()) {
      fetchBarcodeDetails(barcodeInput.trim());
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 pb-24 space-y-4 max-w-md mx-auto font-sans select-none">
      {/* Bluetooth / USB HID Listener */}
      <HardwareHidListener onScan={(code) => fetchBarcodeDetails(code)} />

      {/* Top Header */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-3 rounded-2xl">
        <Link href="/mobile" className="p-2 text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-xs font-extrabold text-white uppercase tracking-wider">Mobil Ürün Sorgulama</h1>
        <div className="w-7" />
      </div>

      {/* Camera Scanner View */}
      <CameraScanner onScan={(code) => fetchBarcodeDetails(code)} scannerMode="LOOKUP" />

      {/* Manual Input Fallback */}
      <form onSubmit={handleManualSearch} className="flex space-x-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            data-scanner-capture="true"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            placeholder="Barkod girin veya okutun..."
            className="w-full bg-slate-900 border border-slate-800 focus:border-cyan-500 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-50"
        >
          {loading ? 'Sorgulanıyor...' : 'Sorgula'}
        </button>
      </form>

      {/* Error Toast */}
      {error && (
        <div className="flex items-center space-x-2 bg-red-950/60 border border-red-800/40 text-red-300 p-3 rounded-xl text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Result Card */}
      {result && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4 shadow-xl">
          {/* Main Info */}
          <div className="flex space-x-3">
            {result.product.imageUrl ? (
              <img
                src={result.product.imageUrl}
                alt={result.product.name}
                className="w-20 h-20 object-cover rounded-xl border border-slate-800 flex-shrink-0"
              />
            ) : (
              <div className="w-20 h-20 bg-slate-800 rounded-xl flex items-center justify-center text-slate-600 flex-shrink-0">
                <Package className="w-8 h-8" />
              </div>
            )}

            <div className="space-y-1 flex-1 min-w-0">
              <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-wider block">
                {result.product.brandName}
              </span>
              <h2 className="text-sm font-bold text-white truncate">{result.product.name}</h2>
              <p className="text-xs font-mono text-slate-400">SKU: {result.variant.sku}</p>
              <div className="flex items-center space-x-2 text-[11px]">
                <span className="bg-slate-800 px-2 py-0.5 rounded text-slate-300 font-mono">
                  Beden: {result.variant.size}
                </span>
                <span className="bg-slate-800 px-2 py-0.5 rounded text-slate-300">
                  Renk: {result.variant.color}
                </span>
              </div>
            </div>
          </div>

          {/* Pricing Gated Info */}
          <div className="grid grid-cols-2 gap-2 border-t border-b border-slate-800 py-3">
            {result.permissions.canViewPrice && (
              <div>
                <span className="text-[10px] text-slate-400 block">Satış Fiyatı</span>
                <span className="text-base font-extrabold text-emerald-400">
                  {result.product.salePrice !== null ? `${result.product.salePrice} ₺` : '-'}
                </span>
              </div>
            )}

            {result.permissions.canViewCost && (
              <div>
                <span className="text-[10px] text-slate-400 block">Alış Maliyeti</span>
                <span className="text-sm font-semibold text-amber-400">
                  {result.product.purchasePrice !== null ? `${result.product.purchasePrice} ₺` : '-'}
                </span>
              </div>
            )}

            <div>
              <span className="text-[10px] text-slate-400 block">Toplam Stok</span>
              <span className="text-base font-black text-cyan-400">{result.stock.total} Adet</span>
            </div>
          </div>

          {/* Shelf Locations */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-300 flex items-center space-x-1">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" />
              <span>Depo & Raf Lokasyonları</span>
            </h3>

            {result.stock.locations.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Henüz hiçbir rafa tanımlanmamış.</p>
            ) : (
              <div className="space-y-1.5">
                {result.stock.locations.map((loc: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex justify-between items-center bg-slate-950 border border-slate-800 p-2.5 rounded-xl text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-200 block">{loc.warehouseName}</span>
                      <span className="text-[10px] font-mono text-cyan-400">Raf: {loc.shelfCode}</span>
                    </div>
                    <span className="font-bold text-emerald-400">{loc.quantity} Adet</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <MobileBottomNavigation />
    </div>
  );
}

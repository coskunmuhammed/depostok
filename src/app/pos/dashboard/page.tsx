'use client';

import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  TrendingUp,
  ShoppingCart,
  Banknote,
  CreditCard,
  RotateCcw,
  Tag,
  Package,
  Calendar,
  Filter,
  RefreshCw,
  Store,
  Clock,
  Award,
} from 'lucide-react';

export default function PosDashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [registers, setRegisters] = useState<any[]>([]);
  const [selectedRegisterId, setSelectedRegisterId] = useState('');
  const [dateRange, setDateRange] = useState({
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });

  useEffect(() => {
    fetchRegisters();
    fetchStats();
  }, [selectedRegisterId, dateRange]);

  const fetchRegisters = async () => {
    try {
      const res = await fetch('/api/v1/registers');
      const data = await res.json();
      if (data.success) setRegisters(data.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchStats = async () => {
    setIsLoading(true);
    try {
      let url = `/api/v1/pos/dashboard?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}T23:59:59`;
      if (selectedRegisterId) url += `&registerId=${selectedRegisterId}`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setStats(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 bg-slate-950 min-h-screen text-slate-100">
      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 text-white shadow-md">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white tracking-wide uppercase">MAĞAZA KASA PANELİ</h1>
            <p className="text-xs text-slate-400">Gerçek zamanlı kasa satış, ciro, iade ve performans analizleri</p>
          </div>
        </div>

        {/* FILTERS */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs">
            <Store className="w-4 h-4 text-sky-400" />
            <select
              value={selectedRegisterId}
              onChange={(e) => setSelectedRegisterId(e.target.value)}
              className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
            >
              <option value="" className="bg-slate-900">Tüm Kasalar</option>
              {registers.map((r) => (
                <option key={r.id} value={r.id} className="bg-slate-900">
                  {r.code} - {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs">
            <Calendar className="w-4 h-4 text-sky-400" />
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) => setDateRange((prev) => ({ ...prev, startDate: e.target.value }))}
              className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
            />
            <span className="text-slate-600">-</span>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) => setDateRange((prev) => ({ ...prev, endDate: e.target.value }))}
              className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
            />
          </div>

          <button
            onClick={fetchStats}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-400 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {isLoading || !stats ? (
        <div className="p-12 text-center text-slate-500 font-bold text-sm">Panel verileri hesaplanıyor...</div>
      ) : (
        <>
          {/* KPI CARDS GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2 shadow-md">
              <div className="flex justify-between items-center text-xs font-bold text-slate-400">
                <span>BUGÜNKÜ CİRO</span>
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-3xl font-black text-emerald-400">
                {stats.totalSalesAmount.toFixed(2)} <span className="text-lg">₺</span>
              </div>
              <div className="text-[11px] text-slate-500 font-semibold">İadeler düşülmeden toplam brüt satış</div>
            </div>

            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2 shadow-md">
              <div className="flex justify-between items-center text-xs font-bold text-slate-400">
                <span>SATIŞ ADEDİ & ORTALAMA SEPET</span>
                <ShoppingCart className="w-5 h-5 text-sky-400" />
              </div>
              <div className="text-3xl font-black text-white">{stats.saleCount} Adet</div>
              <div className="text-[11px] text-sky-400 font-semibold">Ort. Sepet: {stats.averageCartAmount.toFixed(2)} ₺</div>
              {stats.withoutDeviceSaleCount > 0 && (
                <div className="text-[11px] text-amber-400 font-semibold">
                  Yazar kasaya gitmeyen: {stats.withoutDeviceSaleCount} adet · {stats.withoutDeviceSalesAmount.toFixed(2)} ₺
                </div>
              )}
            </div>

            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2 shadow-md">
              <div className="flex justify-between items-center text-xs font-bold text-slate-400">
                <span>ÖDEME TÜRLERİ</span>
                <Banknote className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="text-sm font-bold space-y-1">
                <div className="flex justify-between text-emerald-400">
                  <span>Nakit:</span>
                  <span>{stats.cashSalesTotal.toFixed(2)} ₺</span>
                </div>
                <div className="flex justify-between text-sky-400">
                  <span>Kart:</span>
                  <span>{stats.cardSalesTotal.toFixed(2)} ₺</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-2 shadow-md">
              <div className="flex justify-between items-center text-xs font-bold text-slate-400">
                <span>İADE VE İNDİRİMLER</span>
                <RotateCcw className="w-5 h-5 text-rose-400" />
              </div>
              <div className="text-sm font-bold space-y-1">
                <div className="flex justify-between text-rose-400">
                  <span>İadeler:</span>
                  <span>-{stats.returnTotal.toFixed(2)} ₺</span>
                </div>
                <div className="flex justify-between text-amber-400">
                  <span>İndirimler:</span>
                  <span>-{stats.totalDiscountAmount.toFixed(2)} ₺</span>
                </div>
              </div>
            </div>
          </div>

          {/* LOWER SECTION: TOP PRODUCTS & HOURLY BREAKDOWN */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* TOP SELLING PRODUCTS */}
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-400" /> EN ÇOK SATILAN 10 ÜRÜN
                </h3>
                <span className="text-xs text-slate-500 font-bold">Toplam: {stats.totalItemsSold} Ürün</span>
              </div>

              <div className="divide-y divide-slate-800 overflow-y-auto max-h-80">
                {stats.topSellingProducts.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 text-xs font-semibold">Satış kaydı yok.</div>
                ) : (
                  stats.topSellingProducts.map((p: any, idx: number) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg bg-slate-800 text-sky-400 font-bold flex items-center justify-center text-[11px]">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-white">{p.name}</div>
                          <div className="text-[11px] text-slate-400">Beden: {p.size} / Renk: {p.color}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold text-emerald-400">{p.qty} Adet</div>
                        <div className="text-[11px] text-slate-500">{p.total.toFixed(2)} ₺</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* HOURLY SALES BREAKDOWN */}
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Clock className="w-5 h-5 text-sky-400" /> SAATLİK SATIŞ DAĞILIMI
                </h3>
              </div>

              <div className="divide-y divide-slate-800 overflow-y-auto max-h-80">
                {stats.hourlySalesChart.map((h: any) => (
                  <div key={h.hour} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300 w-16">{h.hour}</span>
                    <div className="flex-1 mx-4 bg-slate-950 h-3 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="bg-gradient-to-r from-sky-500 to-emerald-500 h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            stats.totalSalesAmount > 0 ? (h.amount / stats.totalSalesAmount) * 100 * 5 : 0
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="font-extrabold text-emerald-400 w-24 text-right">{h.amount.toFixed(2)} ₺</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Percent,
  Layers,
  BarChart3,
  PieChart,
  AlertTriangle,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  Tag,
} from 'lucide-react';

export default function RetailDashboardPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [sizeCurve, setSizeCurve] = useState<any[]>([]);
  const [colorPerformance, setColorPerformance] = useState<any[]>([]);
  const [markdownSuggestions, setMarkdownSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [resM, resS, resMdown] = await Promise.all([
        fetch('/api/v1/analytics/retail'),
        fetch('/api/v1/analytics/size-curve'),
        fetch('/api/v1/analytics/markdown-suggestions'),
      ]);

      const dataM = await resM.json();
      const dataS = await resS.json();
      const dataMdown = await resMdown.json();

      if (dataM.success) setMetrics(dataM.data);
      if (dataS.success) setSizeCurve(dataS.data);
      if (dataMdown.success) setMarkdownSuggestions(dataMdown.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-8">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-3 tracking-tight text-white">
            <BarChart3 className="w-8 h-8 text-indigo-400" />
            PERAKENDE YÖNETİM PANELİ
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Perakende satış performansı, beden eğrisi, satış oranı analizi ve formül tabanlı indirim önerileri.
          </p>
        </div>
      </div>

      {/* METRIC CARDS (8 CARDS) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Net Sales */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Net Satış</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-white">{metrics?.netSales || 0} ₺</p>
          <span className="text-[10px] text-slate-500">İadeler düşülmüş net tutar</span>
        </div>

        {/* Gross Margin: the server leaves it out without COST_VIEW. */}
        {metrics?.grossMarginPercent !== undefined && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex justify-between items-start text-slate-400 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">Brüt Kar Marjı</span>
              <TrendingUp className="w-4 h-4 text-indigo-400" />
            </div>
            <p className="text-2xl font-black text-indigo-400">%{metrics.grossMarginPercent}</p>
            <span className="text-[10px] text-slate-500">Tutar: {metrics.grossMarginAmount} ₺</span>
          </div>
        )}

        {/* ABV */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Ort. Sepet Tutarı</span>
            <ShoppingCart className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-white">{metrics?.averageBasketValue || 0} ₺</p>
          <span className="text-[10px] text-slate-500">İşlem başına ortalama tutar</span>
        </div>

        {/* UPT */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Sepet Başı Adet</span>
            <Layers className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-black text-sky-400">{metrics?.unitsPerTransaction || 0}</p>
          <span className="text-[10px] text-slate-500">İşlem başına düşen ürün adedi</span>
        </div>

        {/* Return Rate */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">İade Oranı</span>
            <ArrowDownRight className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-black text-rose-400">%{metrics?.returnRatePercent || 0}</p>
          <span className="text-[10px] text-slate-500">Toplam ciroya göre iade payı</span>
        </div>

        {/* Discount Rate */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">İndirim Oranı</span>
            <Percent className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-2xl font-black text-purple-400">%{metrics?.discountRatePercent || 0}</p>
          <span className="text-[10px] text-slate-500">Uygulanan ortalama iskonto</span>
        </div>

        {/* Sell-Through */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Satış Oranı</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-400">%{metrics?.overallSellThroughPercent || 0}</p>
          <span className="text-[10px] text-slate-500">Satılan / (Satılan + Stok)</span>
        </div>

        {/* Loyalty Share */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="flex justify-between items-start text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Sadakat Müşteri Payı</span>
            <Award className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-amber-400">%{metrics?.loyaltyCustomerSharePercent || 0}</p>
          <span className="text-[10px] text-slate-500">Kayıtlı müşteri satış oranı</span>
        </div>
      </div>

      {/* ANALYTICS SECTION */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* SIZE CURVE ANALYSIS */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-400" />
            Beden Dağılım Performansı
          </h3>

          <div className="space-y-4">
            {sizeCurve.map((item) => (
              <div key={item.size} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-300">
                  <span>Beden {item.size}</span>
                  <span className="font-bold text-indigo-400">%{item.percentage} ({item.quantity} Adet)</span>
                </div>
                <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-600 to-purple-600 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, item.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* MARKDOWN SUGGESTIONS */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            İndirim Değerlendirme Önerileri
          </h3>

          <div className="space-y-3 max-h-[320px] overflow-y-auto pr-2">
            {markdownSuggestions.length === 0 ? (
              <p className="text-slate-500 text-xs italic">İndirim önerilen ölü stok bulunmamaktadır.</p>
            ) : (
              markdownSuggestions.map((m) => (
                <div key={m.variantId} className="bg-slate-950 border border-amber-500/20 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-white">
                    <span>{m.productName} ({m.variantSku})</span>
                    <span className="text-amber-400 font-black">-%{m.suggestedDiscountPercent} Öneri</span>
                  </div>
                  <p className="text-slate-400 text-[11px]">{m.recommendationReason}</p>
                  <div className="flex justify-between text-[10px] text-slate-500 pt-1">
                    <span>Mevcut Stok: {m.currentStock} Adet</span>
                    <span>Satış Oranı: %{m.sellThroughPercent}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

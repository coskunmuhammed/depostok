'use client';

import React, { useState, useEffect } from 'react';
import {
  Tag,
  Plus,
  PlayCircle,
  PauseCircle,
  CheckCircle2,
  Percent,
  Gift,
  ShoppingCart,
  TrendingUp,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { CAMPAIGN_STATUS_LABELS, CAMPAIGN_TYPE_LABELS, labelFor } from '@/lib/status-labels';

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'LIST' | 'SIMULATOR'>('LIST');

  // New Campaign Inputs
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState('PERCENT_DISCOUNT');
  const [discountPercent, setDiscountPercent] = useState('10');
  const [priority, setPriority] = useState('1');

  // Simulator State
  const [simCartVariantId, setSimCartVariantId] = useState('');
  const [simCartQty, setSimCartQty] = useState('2');
  const [simResult, setSimResult] = useState<any>(null);
  const [isSimulating, setIsSimulating] = useState(false);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const fetchCampaigns = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/campaigns');
      const data = await res.json();
      if (data.success) {
        setCampaigns(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          code,
          type,
          priority: Number(priority),
          actions: { discountPercent: Number(discountPercent) },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowCreateModal(false);
        fetchCampaigns();
        setName('');
        setCode('');
      } else {
        alert(data.error || 'Kampanya oluşturulamadı.');
      }
    } catch (e) {
      alert('İşlem başarısız');
    }
  };

  const handleSimulateCart = async () => {
    if (!simCartVariantId) return;
    setIsSimulating(true);
    try {
      const res = await fetch('/api/v1/pos/cart/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ variantId: simCartVariantId, quantity: Number(simCartQty || 1) }],
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSimResult(data.data);
      }
    } catch (e) {
      alert('Simülasyon hatası');
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-3 tracking-tight text-white">
            <Tag className="w-8 h-8 text-indigo-400" />
            PERAKENDE KAMPANYA YÖNETİM MERKEZİ & SİMÜLATÖR
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Kampanya kurguları oluşturun, indirim önceliklerini yönetin ve sepet simülatörü ile canlı test edin.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab('LIST')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'LIST' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Kampanya Listesi ({campaigns.length})
          </button>

          <button
            onClick={() => setActiveTab('SIMULATOR')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'SIMULATOR' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            Kampanya Simülatörü
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Yeni Kampanya Oluştur
          </button>
        </div>
      </div>

      {/* TAB 1: CAMPAIGN LIST */}
      {activeTab === 'LIST' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {campaigns.map((c) => (
            <div key={c.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-bold uppercase tracking-wider mb-2">
                    {c.code}
                  </span>
                  <h3 className="text-lg font-bold text-white">{c.name}</h3>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${c.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
                  {labelFor(CAMPAIGN_STATUS_LABELS, c.status)}
                </span>
              </div>

              <div className="space-y-2 text-xs text-slate-400 border-t border-slate-800/80 pt-3">
                <div className="flex justify-between">
                  <span>Kampanya Tipi:</span>
                  <span className="font-semibold text-slate-200">{labelFor(CAMPAIGN_TYPE_LABELS, c.type)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Öncelik (Priority):</span>
                  <span className="font-semibold text-amber-400">{c.priority}</span>
                </div>
                <div className="flex justify-between">
                  <span>Çakışma Mantığı:</span>
                  <span className="font-semibold text-slate-200">{c.stackable ? 'Üst Üste Biner' : 'En Yüksek İndirim Geçerli'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: CAMPAIGN SIMULATOR */}
      {activeTab === 'SIMULATOR' && (
        <div className="max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Canlı Sepet Kampanya Simülatörü
          </h2>
          <p className="text-slate-400 text-xs mb-6">
            Gerçek veritabanı satışı oluşturmadan sepet tutarını ve geçerli kampanyaları test edin.
          </p>

          <div className="space-y-4 mb-6">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Varyant ID veya Barkod</label>
              <input
                type="text"
                placeholder="Varyant UUID giriniz..."
                value={simCartVariantId}
                onChange={(e) => setSimCartVariantId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Adet</label>
              <input
                type="number"
                value={simCartQty}
                onChange={(e) => setSimCartQty(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              onClick={handleSimulateCart}
              disabled={isSimulating}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl transition-all cursor-pointer"
            >
              {isSimulating ? 'Hesaplanıyor...' : 'Sepet İndirimlerini Hesapla'}
            </button>
          </div>

          {simResult && (
            <div className="bg-slate-950 border border-indigo-500/30 rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Simülasyon Sonuç Raporu</h4>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Brüt Fiyat (Subtotal):</span>
                <span className="font-bold">{simResult.subtotal} ₺</span>
              </div>
              <div className="flex justify-between text-xs text-emerald-400">
                <span>Uygulanan Kampanya İndirimi:</span>
                <span className="font-bold">-{simResult.totalCampaignDiscount} ₺</span>
              </div>
              <div className="flex justify-between text-sm text-white font-black border-t border-slate-800 pt-2">
                <span>Net Ödenecek Tutar:</span>
                <span className="text-emerald-400">{simResult.finalAmount} ₺</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CREATE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4">Yeni Kampanya Ekle</h3>
            <form onSubmit={handleCreateCampaign} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Kampanya Adı</label>
                <input
                  type="text"
                  required
                  placeholder="örn: Yaz Sezonu %20 İndirim"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Kampanya Kodu</label>
                <input
                  type="text"
                  required
                  placeholder="örn: YAZ2026"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">İndirim Oranı (%)</label>
                <input
                  type="number"
                  required
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                >
                  Oluştur ve Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

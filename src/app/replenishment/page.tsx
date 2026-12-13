'use client';

import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  TrendingDown,
  Warehouse,
  Send,
  AlertTriangle,
  CheckCircle2,
  Package,
  Layers,
  ArrowRight,
  ShoppingCart,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/lib/client/api';
import { FormError } from '@/components/ui/FormError';
import { ReplenishmentOrderForm } from '@/components/purchasing/ReplenishmentOrderForm';
import { REPLENISHMENT_STATUS_LABELS, labelFor } from '@/lib/status-labels';

export default function ReplenishmentPage() {
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, number>>({});
  const [isCreatingDraft, setIsCreatingDraft] = useState(false);
  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [createdOrderNumber, setCreatedOrderNumber] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchBranches();
  }, []);

  const fetchBranches = async () => {
    try {
      const registers = await api<any[]>('/api/v1/registers');
      const unique = Array.from(new Map(registers.map((r) => [r.branch.id, r.branch])).values());
      setBranches(unique);
      if (unique.length > 0) {
        setSelectedBranchId(unique[0].id);
        fetchSuggestions(unique[0].id);
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  const fetchSuggestions = async (branchId: string) => {
    if (!branchId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/replenishment?branchId=${branchId}`);
      const data = await res.json();
      if (data.success) {
        setSuggestions(data.data);
        const initialSelections: Record<string, number> = {};
        data.data.forEach((s: any) => {
          if (s.suggestedTransferQty > 0) {
            initialSelections[s.variantId] = s.suggestedTransferQty;
          }
        });
        setSelectedVariants(initialSelections);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSelect = (variantId: string, suggestedQty: number) => {
    setSelectedVariants((prev) => {
      const next = { ...prev };
      if (variantId in next) {
        delete next[variantId];
      } else {
        next[variantId] = suggestedQty;
      }
      return next;
    });
  };

  const handleCreateDraftTransfer = async () => {
    const items = Object.entries(selectedVariants)
      .filter(([, quantity]) => quantity > 0)
      .map(([variantId, quantity]) => ({ variantId, quantity }));

    if (items.length === 0) {
      alert('Lütfen ana depoda stoğu olan en az bir ürün seçiniz.');
      return;
    }

    setIsCreatingDraft(true);
    try {
      const warehouses = await api<any[]>('/api/v1/warehouses');
      const source = warehouses.find((w) => w.type === 'MAIN_WAREHOUSE');
      const target = warehouses.find((w) => w.type === 'STORE' && w.branchId === selectedBranchId);
      if (!source || !target) {
        alert('Transfer için bir ana depo ve şubeye bağlı bir mağaza deposu gereklidir.');
        return;
      }
      const res = await fetch('/api/v1/replenishment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceWarehouseId: source.id,
          targetWarehouseId: target.id,
          items,
          notes: 'Mağaza Otomatik Replenishment Motoru Transfer Taslağı',
        }),
      });

      const data = await res.json();
      if (data.success) {
        alert(`Transfer Taslağı Başarıyla Oluşturuldu! (Evrak No: ${data.data.documentNo})`);
        fetchSuggestions(selectedBranchId);
      } else {
        alert(data.error || 'Transfer taslağı oluşturulamadı.');
      }
    } catch (e) {
      alert('İşlem hatası');
    } finally {
      setIsCreatingDraft(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      {/* HEADER */}
      <div className="flex flex-col gap-4 mb-8 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-3 tracking-tight text-white">
            <RefreshCw className="w-8 h-8 text-emerald-400" />
            OTOMATİK MAĞAZA STOK REPLENISHMENT MOTORU
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Satış hızına ve hedef stok seviyelerine göre ana depodan mağazaya otomatik transfer önerileri üretin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedBranchId}
            onChange={(e) => {
              setSelectedBranchId(e.target.value);
              fetchSuggestions(e.target.value);
            }}
            className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold text-white focus:outline-none"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleCreateDraftTransfer}
            disabled={isCreatingDraft || Object.keys(selectedVariants).length === 0}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Seçilenlerden Transfer Taslağı Oluştur ({Object.keys(selectedVariants).length})
          </button>

          <button
            onClick={() => {
              setCreatedOrderNumber('');
              setIsOrderOpen(true);
            }}
            disabled={Object.keys(selectedVariants).length === 0}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            Satın Alma Siparişi Oluştur
          </button>
        </div>
      </div>

      <FormError message={error} />
      {createdOrderNumber && (
        <div role="status" className="mb-3 p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-semibold">
          {createdOrderNumber} numaralı satın alma siparişi taslağı oluşturuldu.{' '}
          <a href="/purchase-orders" className="underline">Siparişlere git</a>
        </div>
      )}

      {/* MATRIX TABLE */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-4 w-10 text-center">Seç</th>
                <th className="p-4">Ürün Bilgisi</th>
                <th className="p-4">Varyant (Renk/Beden)</th>
                <th className="p-4 text-center">Mağaza Stok</th>
                <th className="p-4 text-center">Hedef Stok</th>
                <th className="p-4 text-center">30 Gün Satış</th>
                <th className="p-4 text-center">Tahmini Tükenme</th>
                <th className="p-4 text-center">Ana Depo Stok</th>
                <th className="p-4 text-center">Önerilen Transfer</th>
                <th className="p-4 text-center">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500 font-medium">
                    Replenishment önerileri hesaplanıyor...
                  </td>
                </tr>
              ) : suggestions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500 font-medium">
                    Tamamlanması gereken stok kalemi bulunmamaktadır. Tüm stok seviyeleri yeterli.
                  </td>
                </tr>
              ) : (
                suggestions.map((s) => {
                  const isSelected = s.variantId in selectedVariants;
                  return (
                    <tr key={s.variantId} className={`hover:bg-slate-800/40 transition-colors ${isSelected ? 'bg-indigo-950/20' : ''}`}>
                      <td className="p-4 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Seç: ${s.variantSku}`}
                          checked={isSelected}
                          onChange={() => handleToggleSelect(s.variantId, s.suggestedTransferQty)}
                          className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0 cursor-pointer"
                        />
                      </td>
                      <td className="p-4 font-bold text-white">
                        {s.productName}
                        <span className="block text-[10px] text-slate-500 font-mono font-normal">{s.variantSku}</span>
                      </td>
                      <td className="p-4 text-slate-300">
                        {s.color} / <span className="font-bold text-amber-400">{s.size}</span>
                      </td>
                      <td className="p-4 text-center font-bold text-slate-200">{s.storeAvailableStock} Adet</td>
                      <td className="p-4 text-center font-bold text-slate-400">{s.targetStock} Adet</td>
                      <td className="p-4 text-center font-bold text-emerald-400">{s.salesVelocity30Days} Adet</td>
                      <td className="p-4 text-center text-slate-400">{s.estimatedDaysToDepletion} Gün</td>
                      <td className="p-4 text-center font-bold text-indigo-400">{s.warehouseAvailableStock} Adet</td>
                      <td className="p-4 text-center font-black text-amber-400 text-sm">+{s.suggestedTransferQty} Adet</td>
                      <td className="p-4 text-center">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            s.status === 'CRITICAL_STOCKOUT'
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              : s.status === 'REPLENISHMENT_NEEDED'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {labelFor(REPLENISHMENT_STATUS_LABELS, s.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isOrderOpen} onClose={() => setIsOrderOpen(false)} maxWidth="2xl" title="İkmal Önerisinden Satın Alma Siparişi">
        <ReplenishmentOrderForm
          suggestions={suggestions.filter((s) => s.variantId in selectedVariants)}
          onCreated={(orderNumber) => {
            setIsOrderOpen(false);
            setCreatedOrderNumber(orderNumber);
          }}
        />
      </Modal>
    </div>
  );
}

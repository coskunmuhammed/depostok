'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function GoodsReceiptsPage() {
  const [receipts, setReceipts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchReceipts();
  }, []);

  const fetchReceipts = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/goods-receipts');
      const data = await res.json();
      if (data.success) {
        setReceipts(data.data);
      } else {
        setError(data.error || 'İrsaliyeler yüklenemedi.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/goods-receipts/${id}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': `UI-GRN-${id}-${Date.now()}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        fetchReceipts();
      } else {
        alert('Hata: ' + data.error);
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center bg-slate-900/80 backdrop-blur border border-slate-800 p-6 rounded-2xl shadow-xl">
          <div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-teal-400 via-emerald-400 to-cyan-400 bg-clip-text text-transparent">
              İrsaliye ve Mal Kabul Yönetimi
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Gelen irsaliye kayıtları, mal kabul teslimat ayrıştırması ve kesinleştirme
            </p>
          </div>
          <Link
            href="/mobile/receive"
            className="px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-sm font-semibold rounded-xl transition shadow-lg shadow-emerald-500/20"
          >
            Barkodlu Mal Kabul Terminali →
          </Link>
        </div>

        {error && (
          <div className="p-4 bg-red-950/80 border border-red-800/80 text-red-300 rounded-xl text-sm">
            {error}
          </div>
        )}

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {loading ? (
            <div className="p-12 text-center text-slate-500 text-sm">İrsaliyeler yükleniyor...</div>
          ) : receipts.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">Henüz kayıtlı irsaliye mal kabul bulunmuyor.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-800/50 text-slate-400 text-xs uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-4">Kabul No</th>
                    <th className="px-6 py-4">İrsaliye No</th>
                    <th className="px-6 py-4">Tedarikçi</th>
                    <th className="px-6 py-4">Depo</th>
                    <th className="px-6 py-4">Durum</th>
                    <th className="px-6 py-4">Tarih</th>
                    <th className="px-6 py-4 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {receipts.map((gr) => (
                    <tr key={gr.id} className="hover:bg-slate-800/30 transition">
                      <td className="px-6 py-4 font-mono font-semibold text-emerald-400">{gr.receiptNumber}</td>
                      <td className="px-6 py-4 font-mono text-slate-300">{gr.deliveryNoteNumber}</td>
                      <td className="px-6 py-4 font-medium text-slate-200">{gr.supplier?.company || '-'}</td>
                      <td className="px-6 py-4 text-slate-300">{gr.warehouse?.name || '-'}</td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            gr.status === 'COMPLETED'
                              ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                              : gr.status === 'CANCELLED'
                              ? 'bg-red-950 text-red-400 border-red-800'
                              : 'bg-amber-950 text-amber-400 border-amber-800'
                          }`}
                        >
                          {gr.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-400 text-xs">
                        {new Date(gr.createdAt).toLocaleDateString('tr-TR')}
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        {gr.status === 'DRAFT' && (
                          <button
                            onClick={() => handleComplete(gr.id)}
                            className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 text-xs font-semibold rounded-lg border border-emerald-500/30 transition"
                          >
                            Kesinleştir (Complete)
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

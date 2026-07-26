'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/purchase-orders');
      const data = await res.json();
      if (data.success) {
        setOrders(data.data);
      } else {
        setError(data.error || 'Siparişler yüklenemedi.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/purchase-orders/${id}/approve`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        fetchOrders();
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
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Satın Alma Siparişleri
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Tedarikçi sipariş süreçleri, durum takibi ve onay yönetimi
            </p>
          </div>
          <Link
            href="/mobile/receive"
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-sm font-semibold rounded-xl transition shadow-lg shadow-indigo-500/20"
          >
            Mobil Mal Kabul Terminali →
          </Link>
        </div>

        {error && (
          <div className="p-4 bg-red-950/80 border border-red-800/80 text-red-300 rounded-xl text-sm">
            {error}
          </div>
        )}

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {loading ? (
            <div className="p-12 text-center text-slate-500 text-sm">Siparişler yükleniyor...</div>
          ) : orders.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">Henüz kayıtlı satın alma siparişi bulunmuyor.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-800/50 text-slate-400 text-xs uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-4">Sipariş No</th>
                    <th className="px-6 py-4">Tedarikçi</th>
                    <th className="px-6 py-4">Durum</th>
                    <th className="px-6 py-4">Toplam Tutar</th>
                    <th className="px-6 py-4">Tarih</th>
                    <th className="px-6 py-4 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {orders.map((po) => (
                    <tr key={po.id} className="hover:bg-slate-800/30 transition">
                      <td className="px-6 py-4 font-mono font-semibold text-indigo-400">{po.orderNumber}</td>
                      <td className="px-6 py-4 font-medium text-slate-200">{po.supplier?.company || '-'}</td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            po.status === 'APPROVED'
                              ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                              : po.status === 'FULLY_RECEIVED'
                              ? 'bg-blue-950 text-blue-400 border-blue-800'
                              : po.status === 'PARTIALLY_RECEIVED'
                              ? 'bg-purple-950 text-purple-400 border-purple-800'
                              : po.status === 'CANCELLED'
                              ? 'bg-red-950 text-red-400 border-red-800'
                              : 'bg-amber-950 text-amber-400 border-amber-800'
                          }`}
                        >
                          {po.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-200">
                        {Number(po.totalAmount).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} {po.currency}
                      </td>
                      <td className="px-6 py-4 text-slate-400 text-xs">
                        {new Date(po.createdAt).toLocaleDateString('tr-TR')}
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        {po.status === 'DRAFT' && (
                          <button
                            onClick={() => handleApprove(po.id)}
                            className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 text-xs font-semibold rounded-lg border border-emerald-500/30 transition"
                          >
                            Onayla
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

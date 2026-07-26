'use client';

import { useState, useEffect } from 'react';

export default function SupplierReturnsPage() {
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchReturns();
  }, []);

  const fetchReturns = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/supplier-returns');
      const data = await res.json();
      if (data.success) {
        setReturns(data.data);
      } else {
        setError(data.error || 'İadeler yüklenemedi.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/supplier-returns/${id}/complete`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        fetchReturns();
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
            <h1 className="text-2xl font-bold bg-gradient-to-r from-rose-400 via-pink-400 to-red-400 bg-clip-text text-transparent">
              Tedarikçi İade Yönetimi
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Tedarikçilere yapılan iadeler ve TEDARIKCI_IADE stok çıkış işlemleri
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-950/80 border border-red-800/80 text-red-300 rounded-xl text-sm">
            {error}
          </div>
        )}

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {loading ? (
            <div className="p-12 text-center text-slate-500 text-sm">İade kayıtları yükleniyor...</div>
          ) : returns.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">Henüz kayıtlı tedarikçi iadesi bulunmuyor.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-800/50 text-slate-400 text-xs uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-4">İade No</th>
                    <th className="px-6 py-4">Tedarikçi</th>
                    <th className="px-6 py-4">Depo</th>
                    <th className="px-6 py-4">Gerekçe</th>
                    <th className="px-6 py-4">Durum</th>
                    <th className="px-6 py-4">Tarih</th>
                    <th className="px-6 py-4 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {returns.map((srt) => (
                    <tr key={srt.id} className="hover:bg-slate-800/30 transition">
                      <td className="px-6 py-4 font-mono font-semibold text-rose-400">{srt.returnNumber}</td>
                      <td className="px-6 py-4 font-medium text-slate-200">{srt.supplier?.company || '-'}</td>
                      <td className="px-6 py-4 text-slate-300">{srt.warehouse?.name || '-'}</td>
                      <td className="px-6 py-4 text-slate-400 text-xs">{srt.reason}</td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            srt.status === 'COMPLETED'
                              ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                              : srt.status === 'CANCELLED'
                              ? 'bg-red-950 text-red-400 border-red-800'
                              : 'bg-amber-950 text-amber-400 border-amber-800'
                          }`}
                        >
                          {srt.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-400 text-xs">
                        {new Date(srt.createdAt).toLocaleDateString('tr-TR')}
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        {srt.status === 'DRAFT' && (
                          <button
                            onClick={() => handleComplete(srt.id)}
                            className="px-3 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 text-xs font-semibold rounded-lg border border-rose-500/30 transition"
                          >
                            İadeyi Tamamla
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

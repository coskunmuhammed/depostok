'use client';

import { useState, useEffect } from 'react';

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchInvoices();
  }, []);

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/invoices');
      const data = await res.json();
      if (data.success) {
        setInvoices(data.data);
      } else {
        setError(data.error || 'Faturalar yüklenemedi.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMatch = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/invoices/${id}/match`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        fetchInvoices();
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
            <h1 className="text-2xl font-bold bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-400 bg-clip-text text-transparent">
              Fatura Eşleştirme (Three-Way Matching)
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Satın Alma Siparişi ↔ İrsaliye ↔ Tedarikçi Faturası kalem bazlı miktar, fiyat ve KDV analizi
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
            <div className="p-12 text-center text-slate-500 text-sm">Faturalar yükleniyor...</div>
          ) : invoices.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">Henüz kayıtlı tedarikçi faturası bulunmuyor.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-800/50 text-slate-400 text-xs uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-4">Fatura No</th>
                    <th className="px-6 py-4">Tedarikçi</th>
                    <th className="px-6 py-4">Fatura Tarihi</th>
                    <th className="px-6 py-4">Toplam Tutar</th>
                    <th className="px-6 py-4">3-Way Match Durumu</th>
                    <th className="px-6 py-4 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-800/30 transition">
                      <td className="px-6 py-4 font-mono font-semibold text-amber-400">{inv.supplierInvoiceNumber}</td>
                      <td className="px-6 py-4 font-medium text-slate-200">{inv.supplier?.company || '-'}</td>
                      <td className="px-6 py-4 text-slate-400 text-xs">
                        {new Date(inv.invoiceDate).toLocaleDateString('tr-TR')}
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-slate-200">
                        {Number(inv.totalAmount).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} {inv.currency}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            inv.status === 'MATCHED'
                              ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                              : inv.status === 'QUANTITY_MISMATCH'
                              ? 'bg-rose-950 text-rose-400 border-rose-800'
                              : inv.status === 'PRICE_MISMATCH'
                              ? 'bg-amber-950 text-amber-400 border-amber-800'
                              : inv.status === 'MULTIPLE_MISMATCH'
                              ? 'bg-purple-950 text-purple-400 border-purple-800'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleMatch(inv.id)}
                          className="px-3 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 text-xs font-semibold rounded-lg border border-amber-500/30 transition"
                        >
                          Eşleştir (Match)
                        </button>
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

'use client';

import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Search,
  Filter,
  Calendar,
  Eye,
  Printer,
  RotateCcw,
  RefreshCw,
  Store,
  User,
  CreditCard,
  Banknote,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronRight,
  X,
  FileText,
  ShieldCheck,
  Building2,
} from 'lucide-react';

import { ReceiptPreviewModal } from '@/components/pos/receipt-preview-modal';
import { AUDIT_ACTION_LABELS, PAYMENT_TYPE_LABELS, SALE_STATUS_LABELS, labelFor } from '@/lib/status-labels';

export default function SalesHistoryPage() {
  const [sales, setSales] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>({ page: 1, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [showDetailDrawer, setShowDetailDrawer] = useState(false);
  const [showReceiptPreviewModal, setShowReceiptPreviewModal] = useState(false);

  // Filters
  const [searchSaleNo, setSearchSaleNo] = useState('');
  const [searchBarcode, setSearchBarcode] = useState('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [withoutDeviceOnly, setWithoutDeviceOnly] = useState(false);

  useEffect(() => {
    fetchSales(1);
  }, [paymentTypeFilter, startDate, endDate, withoutDeviceOnly]);

  const fetchSales = async (page = 1) => {
    setIsLoading(true);
    try {
      let url = `/api/v1/sales?page=${page}&limit=15`;
      if (searchSaleNo) url += `&saleNumber=${encodeURIComponent(searchSaleNo)}`;
      if (searchBarcode) url += `&barcode=${encodeURIComponent(searchBarcode)}`;
      if (paymentTypeFilter) url += `&paymentType=${paymentTypeFilter}`;
      if (withoutDeviceOnly) url += '&withoutDevice=true';
      if (startDate) url += `&startDate=${startDate}`;
      if (endDate) url += `&endDate=${endDate}T23:59:59`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setSales(data.items);
        setPagination(data.pagination);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const openSaleDetail = async (saleId: string) => {
    try {
      const res = await fetch(`/api/v1/sales/${saleId}`);
      const data = await res.json();
      if (data.success) {
        setSelectedSale(data.data);
        setShowDetailDrawer(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleReprintReceipt = (saleId: string) => {
    const printWindow = window.open(`/api/v1/sales/${saleId}/receipt?width=80mm`, '_blank');
    if (printWindow) {
      printWindow.onload = () => printWindow.print();
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-xs font-bold">Tamamlandı</span>;
      case 'HELD':
        return <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/30 text-xs font-bold">Bekletiliyor</span>;
      case 'AWAITING_FISCAL':
        return <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/30 text-xs font-bold">Fiş Bekliyor</span>;
      case 'CANCELLED':
        return <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/30 text-xs font-bold">İptal Edildi</span>;
      case 'RETURNED':
        return <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/30 text-xs font-bold">Tamamen İade</span>;
      case 'PARTIALLY_RETURNED':
        return <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/30 text-xs font-bold">Kısmi İade</span>;
      default:
        return <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 text-xs font-bold">{labelFor(SALE_STATUS_LABELS, status)}</span>;
    }
  };

  return (
    <div className="p-6 space-y-6 bg-slate-950 min-h-screen text-slate-100">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 text-white shadow-md">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white tracking-wide uppercase">SATIŞ GEÇMİŞİ VE İŞLEMLER</h1>
            <p className="text-xs text-slate-400">Tüm perakende satışlar, fiş baskıları ve iade hareketleri</p>
          </div>
        </div>

        {/* FILTERS */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs">
            <Search className="w-4 h-4 text-sky-400" />
            <input
              type="text"
              placeholder="Satış No..."
              value={searchSaleNo}
              onChange={(e) => setSearchSaleNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchSales(1)}
              className="bg-transparent text-slate-200 font-bold focus:outline-none w-32"
            />
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs">
            <Filter className="w-4 h-4 text-sky-400" />
            <select
              value={paymentTypeFilter}
              onChange={(e) => setPaymentTypeFilter(e.target.value)}
              className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
            >
              <option value="" className="bg-slate-900">Tüm Ödeme Yöntemleri</option>
              <option value="CASH" className="bg-slate-900">Nakit</option>
              <option value="CREDIT_CARD" className="bg-slate-900">Kredi Kartı</option>
              <option value="BANK_TRANSFER" className="bg-slate-900">Havale / EFT</option>
              <option value="GIFT_CARD" className="bg-slate-900">Hediye Kartı</option>
              <option value="LOYALTY_POINTS" className="bg-slate-900">Sadakat Puanı</option>
            </select>
          </div>

          <label className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 text-xs font-bold text-slate-200 cursor-pointer">
            <input type="checkbox" checked={withoutDeviceOnly} onChange={(e) => setWithoutDeviceOnly(e.target.checked)} />
            Yazar kasasız
          </label>

          <button
            onClick={() => fetchSales(1)}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl transition-all shadow-md"
          >
            Filtrele
          </button>
        </div>
      </div>

      {/* SALES DATATABLE */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-950/80 text-slate-400 text-xs uppercase font-bold border-b border-slate-800">
                <th className="p-4">SATIS NO</th>
                <th className="p-4">TARIH / SAAT</th>
                <th className="p-4">KASA</th>
                <th className="p-4">KASIYER</th>
                <th className="p-4 text-center">ÜRÜN KALEMİ</th>
                <th className="p-4 text-right">TOPLAM TUTAR</th>
                <th className="p-4 text-center">ÖDEME ŞEKLİ</th>
                <th className="p-4 text-center">DURUM</th>
                <th className="p-4 text-center">İŞLEMLER</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs font-semibold text-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-500 font-bold">Yükleniyor...</td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-500 font-bold">Satış kaydı bulunamadı.</td>
                </tr>
              ) : (
                sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-850/60 transition-colors">
                    <td className="p-4 font-extrabold text-white">
                      {sale.saleNumber}
                      {sale.eInvoice?.status === 'ISSUED' && (
                        <span className="block text-[11px] font-semibold text-sky-400">e-Arşiv {sale.eInvoice.number}</span>
                      )}
                      {sale.fiscalDocument && (
                        <span className="block text-[11px] font-semibold text-slate-400">ÖKC fişi {sale.fiscalDocument.receiptNo}</span>
                      )}
                      {sale.withoutDevice && (
                        <span className="block text-[11px] font-semibold text-amber-400">
                          Yazar kasasız{sale.externalDocumentNo ? ` · Belge ${sale.externalDocumentNo}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-slate-400">{new Date(sale.createdAt).toLocaleString('tr-TR')}</td>
                    <td className="p-4">{sale.register?.name || 'KASA-01'}</td>
                    <td className="p-4">{sale.user?.name}</td>
                    <td className="p-4 text-center font-bold">{sale.items?.length || 0} Kalem</td>
                    <td className="p-4 text-right font-extrabold text-emerald-400 text-sm">
                      {Number(sale.finalAmount).toFixed(2)} ₺
                    </td>
                    <td className="p-4 text-center">
                      {sale.payments?.map((p: any) => labelFor(PAYMENT_TYPE_LABELS, p.paymentType)).join(', ') || 'Nakit'}
                    </td>
                    <td className="p-4 text-center">{getStatusBadge(sale.status)}</td>
                    <td className="p-4 text-center space-x-2">
                      <button
                        onClick={() => openSaleDetail(sale.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400 transition-colors"
                        title="Detay Görüntüle"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {!sale.fiscalDocument && !sale.eInvoice && sale.status !== 'AWAITING_FISCAL' && (
                        <button
                          onClick={() => handleReprintReceipt(sale.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 transition-colors"
                          title="Fiş Tekrar Bas"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>Toplam {pagination.total || 0} Satış Kaydı</span>
          <div className="flex gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => fetchSales(pagination.page - 1)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 font-bold"
            >
              Önceki
            </button>
            <span className="px-3 py-1.5 bg-slate-900 rounded-lg text-white font-bold">{pagination.page} / {pagination.totalPages}</span>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => fetchSales(pagination.page + 1)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 font-bold"
            >
              Sonraki
            </button>
          </div>
        </div>
      </div>

      {/* SALE DETAIL DRAWER / MODAL */}
      {showDetailDrawer && selectedSale && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border-l border-slate-800 w-full max-w-2xl h-full p-6 overflow-y-auto space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-black text-xl text-white flex items-center gap-2">
                  <Receipt className="w-6 h-6 text-sky-400" /> {selectedSale.saleNumber}
                </h3>
                <p className="text-xs text-slate-400">Satış Detayları ve Denetim Kayıtları</p>
              </div>
              <button onClick={() => setShowDetailDrawer(false)} className="p-2 text-slate-400 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* General Metadata */}
            <div className="grid grid-cols-2 gap-4 bg-slate-950 p-4 rounded-2xl border border-slate-800 text-xs">
              <div><span className="text-slate-500">Tarih:</span> <strong className="text-white">{new Date(selectedSale.createdAt).toLocaleString('tr-TR')}</strong></div>
              <div><span className="text-slate-500">Kasiyer:</span> <strong className="text-white">{selectedSale.user?.name}</strong></div>
              <div><span className="text-slate-500">Kasa:</span> <strong className="text-white">{selectedSale.register?.code || 'KASA-01'}</strong></div>
              <div><span className="text-slate-500">Durum:</span> {getStatusBadge(selectedSale.status)}</div>
              {selectedSale.withoutDevice && (
                <div className="col-span-2">
                  <span className="text-slate-500">Yazar kasasız:</span>{' '}
                  <strong className="text-amber-400">
                    yazar kasaya gönderilmeden kaydedildi{selectedSale.externalDocumentNo ? `; belge no ${selectedSale.externalDocumentNo}` : ''}
                  </strong>
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Satılan Ürünler (Satış Anındaki Bilgiler)</h4>
              <div className="bg-slate-950 rounded-2xl border border-slate-800 divide-y divide-slate-800 text-xs">
                {selectedSale.items?.map((item: any) => (
                  <div key={item.id} className="p-3 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-white">{item.productNameSnapshot}</div>
                      <div className="text-slate-400">
                        {item.variantSkuSnapshot} • {item.sizeSnapshot}/{item.colorSnapshot} • {item.quantity} Adet x {Number(item.unitPrice).toFixed(2)} ₺
                      </div>
                    </div>
                    <div className="font-extrabold text-emerald-400">
                      {Number(item.lineTotal).toFixed(2)} ₺
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial Breakdown */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between"><span>Ara Toplam:</span><span>{Number(selectedSale.subtotal).toFixed(2)} ₺</span></div>
              <div className="flex justify-between text-amber-400"><span>Toplam İndirim:</span><span>-{Number(selectedSale.discount).toFixed(2)} ₺</span></div>
              <div className="flex justify-between text-slate-400"><span>KDV Dahil Tutarlar:</span><span>{Number(selectedSale.vatAmount).toFixed(2)} ₺</span></div>
              <div className="flex justify-between font-black text-emerald-400 text-base border-t border-slate-800 pt-2">
                <span>GENEL TOPLAM:</span><span>{Number(selectedSale.finalAmount).toFixed(2)} ₺</span>
              </div>
            </div>

            {/* Payments */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ödeme Kayıtları</h4>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 divide-y divide-slate-800 text-xs">
                {selectedSale.payments?.map((p: any) => (
                  <div key={p.id} className="py-1.5 flex justify-between">
                    <span className="font-bold text-slate-300">{labelFor(PAYMENT_TYPE_LABELS, p.paymentType)}</span>
                    <span className="font-extrabold text-white">{Number(p.amount).toFixed(2)} ₺</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Audit Logs */}
            {selectedSale.auditLogs && selectedSale.auditLogs.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Denetim Kayıtları</h4>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-[11px]">
                  {selectedSale.auditLogs.map((log: any) => (
                    <div key={log.id} className="border-b border-slate-800/50 pb-2">
                      <div className="flex justify-between font-bold text-slate-300">
                        <span>{labelFor(AUDIT_ACTION_LABELS, log.action)}</span>
                        <span className="text-slate-500">{new Date(log.createdAt).toLocaleTimeString('tr-TR')}</span>
                      </div>
                      <div className="text-slate-400">{log.user?.name || 'Sistem'}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Footer */}
            <div className="pt-4 flex gap-3 border-t border-slate-800">
              {selectedSale.eInvoice?.status === 'ISSUED' && (
                <a href={`/api/v1/fiscal/sales/${selectedSale.id}/invoice`} target="_blank" rel="noreferrer" className="self-center text-xs font-bold text-sky-400 underline">
                  e-Arşiv faturası {selectedSale.eInvoice.number} (PDF)
                </a>
              )}
              {selectedSale.fiscalDocument ? (
                <p className="text-xs text-slate-300">Mali fiş yazar kasadan kesildi: <strong>{selectedSale.fiscalDocument.receiptNo}</strong></p>
              ) : selectedSale.status === 'AWAITING_FISCAL' ? (
                <p className="text-xs text-amber-300">Fiş henüz kesilmedi. Yazar Kasa ekranından sonuçlandırın.</p>
              ) : selectedSale.eInvoice ? null : (
                <button
                  onClick={() => setShowReceiptPreviewModal(true)}
                  className="flex-1 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" /> Satış Bilgi Fişi Önizle & Yazdır (80mm)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT PREVIEW MODAL */}
      <ReceiptPreviewModal
        isOpen={showReceiptPreviewModal}
        saleData={selectedSale}
        onClose={() => setShowReceiptPreviewModal(false)}
      />
    </div>
  );
}

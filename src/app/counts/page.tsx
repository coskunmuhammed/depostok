'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { formatDate, formatNumber } from '@/lib/formatters';
import { FileCheck, Plus, Smartphone, Eye, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import Link from 'next/link';

interface CountSessionRecord {
  id: string;
  sessionNumber: string;
  warehouseName: string;
  isBlindCount: boolean;
  status: string;
  expectedCount: number;
  countedCount: number;
  discrepancyCount: number;
  createdByName: string;
  createdAt: string;
}

const SAMPLE_COUNTS: CountSessionRecord[] = [
  {
    id: 'cnt-1',
    sessionNumber: 'SAY-2026-0003',
    warehouseName: 'Didim Ana Depo (A Bölgesi)',
    isBlindCount: true,
    status: 'WAITING_APPROVAL',
    expectedCount: 450,
    countedCount: 438,
    discrepancyCount: -12,
    createdByName: 'Ayşe Kaya',
    createdAt: '2026-07-27T08:00:00',
  },
  {
    id: 'cnt-2',
    sessionNumber: 'SAY-2026-0002',
    warehouseName: 'Didim Mağaza',
    isBlindCount: true,
    status: 'APPROVED',
    expectedCount: 120,
    countedCount: 120,
    discrepancyCount: 0,
    createdByName: 'Mehmet Yılmaz',
    createdAt: '2026-07-20T10:00:00',
  },
];

export default function CountsPage() {
  const [sessions, setSessions] = useState<CountSessionRecord[]>(SAMPLE_COUNTS);
  const [selectedSession, setSelectedSession] = useState<CountSessionRecord | null>(null);
  const [isVarianceModalOpen, setIsVarianceModalOpen] = useState(false);

  const columns: Column<CountSessionRecord>[] = [
    {
      key: 'sessionNumber',
      header: 'Oturum No',
      accessor: (item) => <span className="font-mono font-bold text-slate-900">{item.sessionNumber}</span>,
      sortable: true,
    },
    {
      key: 'warehouseName',
      header: 'Depo / Bölge',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.warehouseName}</span>,
    },
    {
      key: 'isBlindCount',
      header: 'Kör Sayım',
      accessor: (item) => (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          {item.isBlindCount ? 'Evet (Blind)' : 'Hayır'}
        </span>
      ),
      align: 'center',
    },
    {
      key: 'countedCount',
      header: 'Sayılan / Beklenen',
      accessor: (item) => (
        <span className="font-bold text-slate-900">
          {item.countedCount} / {item.expectedCount}
        </span>
      ),
      align: 'right',
    },
    {
      key: 'discrepancyCount',
      header: 'Fark',
      accessor: (item) => (
        <span
          className={
            item.discrepancyCount < 0
              ? 'font-bold text-rose-600'
              : item.discrepancyCount > 0
              ? 'font-bold text-emerald-600'
              : 'font-semibold text-slate-500'
          }
        >
          {item.discrepancyCount > 0 ? `+${item.discrepancyCount}` : item.discrepancyCount}
        </span>
      ),
      align: 'right',
      sortable: true,
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} />,
      align: 'center',
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-2">
          {item.status === 'WAITING_APPROVAL' && (
            <button
              onClick={() => {
                setSelectedSession(item);
                setIsVarianceModalOpen(true);
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-2.5 py-1 rounded-lg shadow-xs cursor-pointer"
            >
              Fark İncele & Onayla
            </button>
          )}
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Stok Sayım Oturumları"
        subtitle="Masaüstü sayım takibi, kör sayım (blind count) modu ve sayım farkı onay ekranı."
        breadcrumbs={[{ label: 'Sayım' }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => alert('Yeni Sayım Oturumu Başlatıldı')}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yeni Sayım Başlat</span>
            </button>
            <Link
              href="/mobile/count"
              className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 text-sky-600" />
              <span>Mobil Sayım Ekranı</span>
            </Link>
          </div>
        }
      />

      <DataTable
        columns={columns}
        data={sessions}
        keyExtractor={(item) => item.id}
        totalCount={sessions.length}
        exportFileName="didim-sayim-oturumlari"
        searchPlaceholder="Oturum no veya depo arayın..."
      />

      {/* Sayım Farkı İnceleme ve Onay Modalı (Section 11 Variance Screen) */}
      {selectedSession && (
        <Modal
          isOpen={isVarianceModalOpen}
          onClose={() => setIsVarianceModalOpen(false)}
          maxWidth="2xl"
          title={`Sayım Fark Analizi ve Onay — ${selectedSession.sessionNumber}`}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border rounded-lg text-center">
                <div className="text-slate-500 font-semibold">Beklenen Toplam</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{selectedSession.expectedCount}</div>
              </div>
              <div className="p-3 bg-slate-50 border rounded-lg text-center">
                <div className="text-slate-500 font-semibold">Sayılan Toplam</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{selectedSession.countedCount}</div>
              </div>
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-center text-rose-900">
                <div className="text-rose-700 font-semibold">Net Sayım Farkı</div>
                <div className="text-lg font-black text-rose-700 mt-1">{selectedSession.discrepancyCount} Adet</div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-100 font-bold uppercase text-slate-700 text-[10px]">
                  <tr>
                    <th className="p-2.5">Ürün Varyant</th>
                    <th className="p-2.5 text-right">Beklenen</th>
                    <th className="p-2.5 text-right">Sayılan</th>
                    <th className="p-2.5 text-right">Fark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold">
                  <tr>
                    <td className="p-2.5">Slim Fit Polo Tişört (Siyah - M)</td>
                    <td className="p-2.5 text-right">16</td>
                    <td className="p-2.5 text-right">4</td>
                    <td className="p-2.5 text-right font-bold text-rose-600">-12 (Eksik)</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Yönetici Onay Açıklaması</label>
              <textarea
                rows={2}
                placeholder="Sayım farkı gerekçesini yazınız..."
                className="w-full border rounded-lg p-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => setIsVarianceModalOpen(false)}
                className="bg-white border text-slate-700 font-semibold text-xs px-3 py-2 rounded-lg"
              >
                Vazgeç
              </button>
              <button
                onClick={() => {
                  alert('Sayım farkları onaylandı ve Ledger düzeltme hareketleri kaydedildi.');
                  setIsVarianceModalOpen(false);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg"
              >
                Sayım Farklarını Onayla & Düzelt
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}

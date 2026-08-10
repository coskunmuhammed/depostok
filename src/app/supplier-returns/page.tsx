'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/formatters';
import { RotateCcw, Plus, CheckCircle2, Eye } from 'lucide-react';

interface SupplierReturnRecordUI {
  id: string;
  returnNumber: string;
  supplierName: string;
  warehouseName: string;
  reason: string;
  status: string;
  createdAt: string;
}

const SAMPLE_RETURNS: SupplierReturnRecordUI[] = [
  {
    id: 'srt-1',
    returnNumber: 'SRT-2026-0004',
    supplierName: 'ZARA Tekstil San. Tic. A.Ş.',
    warehouseName: 'Didim Ana Depo',
    reason: 'Karantina incelemesinde defolu kumaş tespiti (Hasarlı kabul)',
    status: 'COMPLETED',
    createdAt: '2026-07-26T15:00:00',
  },
  {
    id: 'srt-2',
    returnNumber: 'SRT-2026-0003',
    supplierName: 'Mango İthalat İhracat A.Ş.',
    warehouseName: 'Didim Ana Depo',
    reason: 'Sipariş edilmeyen yanlış beden gönderimi',
    status: 'DRAFT',
    createdAt: '2026-07-27T09:00:00',
  },
];

export default function SupplierReturnsPage() {
  const [returns, setReturns] = useState<SupplierReturnRecordUI[]>(SAMPLE_RETURNS);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchReturns();
  }, []);

  const fetchReturns = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/supplier-returns');
      const data = await res.json();
      if (data.success && data.data && data.data.length > 0) {
        setReturns(data.data.map((srt: any) => ({
          id: srt.id,
          returnNumber: srt.returnNumber,
          supplierName: srt.supplier?.company || 'Tedarikçi',
          warehouseName: srt.warehouse?.name || 'Didim Ana Depo',
          reason: srt.reason,
          status: srt.status,
          createdAt: srt.createdAt,
        })));
      }
    } catch (err) {
      console.warn('API fallback to sample return data');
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

  const columns: Column<SupplierReturnRecordUI>[] = [
    {
      key: 'returnNumber',
      header: 'İade No',
      accessor: (item) => <span className="font-mono font-bold text-slate-900">{item.returnNumber}</span>,
      sortable: true,
    },
    {
      key: 'supplierName',
      header: 'Tedarikçi',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.supplierName}</span>,
    },
    {
      key: 'warehouseName',
      header: 'Depo',
      accessor: (item) => <span className="text-slate-600">{item.warehouseName}</span>,
    },
    {
      key: 'reason',
      header: 'İade Gerekçesi',
      accessor: (item) => <span className="text-slate-600 text-xs truncate max-w-xs">{item.reason}</span>,
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} />,
      align: 'center',
    },
    {
      key: 'createdAt',
      header: 'Tarih',
      accessor: (item) => <span className="text-slate-500">{formatDate(item.createdAt, true)}</span>,
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-2">
          {item.status === 'DRAFT' && (
            <button
              onClick={() => handleComplete(item.id)}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3 py-1 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              İadeyi Tamamla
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
        title="Tedarikçi İade Yönetimi"
        subtitle="Hasarlı, kusurlu veya yanlış gelen ürünlerin tedarikçiye iadesi ve TEDARIKCI_IADE stok düşüşü."
        breadcrumbs={[{ label: 'Tedarikçi İadeleri' }]}
        actions={
          <button
            onClick={() => alert('İade Oluşturma Sihirbazı')}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni İade Kaydı Oluştur</span>
          </button>
        }
      />

      <DataTable
        columns={columns}
        data={returns}
        keyExtractor={(item) => item.id}
        isLoading={loading}
        totalCount={returns.length}
        exportFileName="didim-tedarikci-iadeleri"
        searchPlaceholder="İade no, tedarikçi veya gerekçe arayın..."
      />
    </AppShell>
  );
}

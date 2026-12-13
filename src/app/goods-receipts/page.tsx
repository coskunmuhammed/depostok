'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { GoodsReceiptWizard } from '@/components/purchasing/GoodsReceiptWizard';
import { FormError } from '@/components/ui/FormError';
import { formatDate } from '@/lib/formatters';
import { GOODS_RECEIPT_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { Plus, Eye, Smartphone } from 'lucide-react';
import Link from 'next/link';

interface GoodsReceiptRecord {
  id: string;
  receiptNumber: string;
  deliveryNoteNumber: string;
  supplierName: string;
  warehouseName: string;
  status: string;
  createdAt: string;
}

export default function GoodsReceiptsPage() {
  const [receipts, setReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [warning, setWarning] = useState('');

  useEffect(() => {
    fetchReceipts();
  }, []);

  const fetchReceipts = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/goods-receipts');
      const data = await res.json();
      if (data.success) {
        setLoadError('');
        setReceipts(data.data.map((g: any) => ({
          id: g.id,
          receiptNumber: g.receiptNumber,
          deliveryNoteNumber: g.deliveryNoteNumber,
          supplierName: g.supplier?.company || 'Tedarikçi',
          warehouseName: g.warehouse?.name || '-',
          status: g.status,
          createdAt: g.createdAt,
        })));
      } else {
        setLoadError(data.error || 'Mal kabuller yüklenemedi.');
      }
    } catch (e) {
      setLoadError('Mal kabuller yüklenemedi.');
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

  const columns: Column<GoodsReceiptRecord>[] = [
    {
      key: 'receiptNumber',
      header: 'Kabul No',
      accessor: (item) => (
        <span className="font-mono font-bold text-slate-900">{item.receiptNumber}</span>
      ),
      sortable: true,
    },
    {
      key: 'deliveryNoteNumber',
      header: 'İrsaliye No',
      accessor: (item) => <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-xs">{item.deliveryNoteNumber}</span>,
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
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} label={labelFor(GOODS_RECEIPT_STATUS_LABELS, item.status)} />,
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
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-2.5 py-1 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              Kesinleştir
            </button>
          )}
          <button
            onClick={() => alert(`İrsaliye Detayı: ${item.receiptNumber}`)}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="İrsaliye ve Mal Kabul Yönetimi"
        subtitle="Barkodlu mal kabul teslimatı, sağlam/hasarlı/reddedilen ayrımı ve lokasyona stok aktarımı."
        breadcrumbs={[{ label: 'Mal Kabul' }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setWarning('');
                setIsWizardOpen(true);
              }}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yeni Mal Kabul Başlat</span>
            </button>
            <Link
              href="/mobile/receive"
              className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 text-sky-600" />
              <span>El Terminali Modu</span>
            </Link>
          </div>
        }
      />

      <FormError message={loadError || warning} />

      <DataTable
        columns={columns}
        data={receipts}
        keyExtractor={(item) => item.id}
        isLoading={loading}
        totalCount={receipts.length}
        exportFileName="didim-mal-kabul-listesi"
        searchPlaceholder="Kabul no, irsaliye no veya tedarikçi arayın..."
      />

      <Modal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        maxWidth="2xl"
        title="Mal Kabul Sihirbazı"
      >
        <GoodsReceiptWizard
          onSaved={(message) => {
            setIsWizardOpen(false);
            setWarning(message ?? '');
            fetchReceipts();
          }}
        />
      </Modal>
    </AppShell>
  );
}

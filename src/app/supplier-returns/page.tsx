'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { SupplierReturnWizard } from '@/components/purchasing/SupplierReturnWizard';
import { FormError } from '@/components/ui/FormError';
import { formatDate } from '@/lib/formatters';
import { SUPPLIER_RETURN_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { Plus } from 'lucide-react';

interface SupplierReturnRecordUI {
  id: string;
  returnNumber: string;
  supplierName: string;
  warehouseName: string;
  reason: string;
  status: string;
  createdAt: string;
}

export default function SupplierReturnsPage() {
  const [returns, setReturns] = useState<SupplierReturnRecordUI[]>([]);
  const [loading, setLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    fetchReturns();
  }, []);

  const fetchReturns = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/supplier-returns');
      const data = await res.json();
      if (data.success) {
        setLoadError('');
        setReturns(data.data.map((srt: any) => ({
          id: srt.id,
          returnNumber: srt.returnNumber,
          supplierName: srt.supplier?.company || 'Tedarikçi',
          warehouseName: srt.warehouse?.name || '-',
          reason: srt.reason,
          status: srt.status,
          createdAt: srt.createdAt,
        })));
      } else {
        setLoadError(data.error || 'İadeler yüklenemedi.');
      }
    } catch (err) {
      setLoadError('İadeler yüklenemedi.');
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
      accessor: (item) => <StatusBadge status={item.status} label={labelFor(SUPPLIER_RETURN_STATUS_LABELS, item.status)} />,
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
            onClick={() => setIsWizardOpen(true)}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni İade Kaydı Oluştur</span>
          </button>
        }
      />

      <FormError message={loadError} />

      <DataTable
        columns={columns}
        data={returns}
        keyExtractor={(item) => item.id}
        isLoading={loading}
        totalCount={returns.length}
        exportFileName="didim-tedarikci-iadeleri"
        searchPlaceholder="İade no, tedarikçi veya gerekçe arayın..."
      />

      <Modal isOpen={isWizardOpen} onClose={() => setIsWizardOpen(false)} maxWidth="2xl" title="Tedarikçi İade Sihirbazı">
        <SupplierReturnWizard
          onCreated={() => {
            setIsWizardOpen(false);
            fetchReturns();
          }}
        />
      </Modal>
    </AppShell>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { PurchaseOrderWizard } from '@/components/purchasing/PurchaseOrderWizard';
import { FormError } from '@/components/ui/FormError';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { PURCHASE_ORDER_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { Plus, Eye } from 'lucide-react';

interface PurchaseOrderRecord {
  id: string;
  orderNumber: string;
  supplierName: string;
  warehouseName: string;
  status: string;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  createdAt: string;
}

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/purchase-orders');
      const data = await res.json();
      if (data.success) {
        setLoadError('');
        setOrders(data.data.map((p: any) => ({
          id: p.id,
          orderNumber: p.orderNumber,
          supplierName: p.supplier?.company || 'Tedarikçi',
          warehouseName: p.warehouse?.name || '-',
          status: p.status,
          subtotal: Number(p.subtotal || 0),
          vatAmount: Number(p.vatAmount || 0),
          totalAmount: Number(p.totalAmount || 0),
          createdAt: p.createdAt,
        })));
      } else {
        setLoadError(data.error || 'Siparişler yüklenemedi.');
      }
    } catch (e) {
      setLoadError('Siparişler yüklenemedi.');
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
        alert(data.error || 'Onaylanamadı');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const columns: Column<PurchaseOrderRecord>[] = [
    {
      key: 'orderNumber',
      header: 'Sipariş No',
      accessor: (item) => (
        <span className="font-mono font-bold text-slate-900">{item.orderNumber}</span>
      ),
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
      accessor: (item) => <span className="text-slate-600 font-medium">{item.warehouseName}</span>,
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} label={labelFor(PURCHASE_ORDER_STATUS_LABELS, item.status)} />,
      align: 'center',
    },
    {
      key: 'totalAmount',
      header: 'Toplam Tutar',
      accessor: (item) => <span className="font-bold text-slate-900">{formatCurrency(item.totalAmount)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'createdAt',
      header: 'Tarih',
      accessor: (item) => <span className="text-slate-500">{formatDate(item.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-2">
          {item.status === 'DRAFT' && (
            <button
              onClick={() => handleApprove(item.id)}
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              Onayla
            </button>
          )}
          <button
            onClick={() => alert(`Sipariş detayı: ${item.orderNumber}`)}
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
        title="Satın Alma Siparişleri (PO)"
        subtitle="Tedarikçi sipariş süreçleri, stepper wizard ile sipariş açma ve onay yönetimi."
        breadcrumbs={[{ label: 'Satın Alma' }]}
        actions={
          <button
            onClick={() => setIsWizardOpen(true)}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Sipariş Oluştur</span>
          </button>
        }
      />

      <FormError message={loadError} />

      <DataTable
        columns={columns}
        data={orders}
        keyExtractor={(item) => item.id}
        isLoading={loading}
        totalCount={orders.length}
        exportFileName="didim-satin-alma-siparisleri"
        searchPlaceholder="Sipariş no veya tedarikçi arayın..."
      />

      <Modal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        maxWidth="2xl"
        title="Yeni Satın Alma Siparişi Oluşturma Sihirbazı"
      >
        <PurchaseOrderWizard
          onCreated={() => {
            setIsWizardOpen(false);
            fetchOrders();
          }}
        />
      </Modal>
    </AppShell>
  );
}

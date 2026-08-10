'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, Suspense } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { Receipt, RefreshCw, CheckCircle2, AlertTriangle, Eye } from 'lucide-react';

interface InvoiceRecordUI {
  id: string;
  supplierInvoiceNumber: string;
  supplierName: string;
  invoiceDate: string;
  totalAmount: number;
  currency: string;
  status: string;
}

const SAMPLE_INVOICES: InvoiceRecordUI[] = [
  {
    id: 'inv-1',
    supplierInvoiceNumber: 'FAT-2026-0044',
    supplierName: 'ZARA Tekstil San. Tic. A.Ş.',
    invoiceDate: '2026-07-27T10:00:00',
    totalAmount: 54000.00,
    currency: 'TRY',
    status: 'PRICE_MISMATCH',
  },
  {
    id: 'inv-2',
    supplierInvoiceNumber: 'FAT-2026-0043',
    supplierName: 'Mango İthalat İhracat A.Ş.',
    invoiceDate: '2026-07-26T14:30:00',
    totalAmount: 33600.00,
    currency: 'TRY',
    status: 'MATCHED',
  },
];

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRecordUI[]>(SAMPLE_INVOICES);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchInvoices();
  }, []);

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/invoices');
      const data = await res.json();
      if (data.success && data.data && data.data.length > 0) {
        setInvoices(data.data.map((inv: any) => ({
          id: inv.id,
          supplierInvoiceNumber: inv.supplierInvoiceNumber,
          supplierName: inv.supplier?.company || 'Tedarikçi',
          invoiceDate: inv.invoiceDate,
          totalAmount: Number(inv.totalAmount || 0),
          currency: inv.currency || 'TRY',
          status: inv.status,
        })));
      }
    } catch (err) {
      console.warn('API fallback to sample invoice data');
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

  const columns: Column<InvoiceRecordUI>[] = [
    {
      key: 'supplierInvoiceNumber',
      header: 'Fatura No',
      accessor: (item) => <span className="font-mono font-bold text-slate-900">{item.supplierInvoiceNumber}</span>,
      sortable: true,
    },
    {
      key: 'supplierName',
      header: 'Tedarikçi',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.supplierName}</span>,
    },
    {
      key: 'invoiceDate',
      header: 'Fatura Tarihi',
      accessor: (item) => <span className="text-slate-500">{formatDate(item.invoiceDate)}</span>,
    },
    {
      key: 'totalAmount',
      header: 'Toplam Tutar',
      accessor: (item) => <span className="font-bold text-slate-900">{formatCurrency(item.totalAmount)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'status',
      header: '3-Way Match Durumu',
      accessor: (item) => <StatusBadge status={item.status} />,
      align: 'center',
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={() => handleMatch(item.id)}
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 py-1 rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            Yeniden Eşleştir (Match)
          </button>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Fatura Eşleştirme (Three-Way Invoice Matching)"
        subtitle="Satın Alma Siparişi (PO) ↔ Mal Kabul İrsaliyesi ↔ Tedarikçi Faturası 3 yollu kalem bazlı analiz."
        breadcrumbs={[{ label: 'Faturalar' }]}
      />

      <Suspense fallback={<div className="p-8 text-center text-xs">Yükleniyor...</div>}>
        <DataTable
          columns={columns}
          data={invoices}
          keyExtractor={(item) => item.id}
          isLoading={loading}
          totalCount={invoices.length}
          exportFileName="didim-fatura-eslestirme"
          searchPlaceholder="Fatura no veya tedarikçi arayın..."
        />
      </Suspense>
    </AppShell>
  );
}

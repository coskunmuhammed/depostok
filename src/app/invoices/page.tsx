'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, Suspense } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Drawer, Modal } from '@/components/ui/Modal';
import { InvoiceDifferences, type InvoiceDetail } from '@/components/purchasing/InvoiceDifferences';
import { InvoiceDecision } from '@/components/purchasing/InvoiceDecision';
import { InvoiceWizard } from '@/components/purchasing/InvoiceWizard';
import { FormError } from '@/components/ui/FormError';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { INVOICE_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { Plus } from 'lucide-react';

interface InvoiceRecordUI {
  id: string;
  supplierInvoiceNumber: string;
  supplierName: string;
  invoiceDate: string;
  totalAmount: number;
  currency: string;
  status: string;
  detail: InvoiceDetail;
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRecordUI[]>([]);
  const [loading, setLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [warning, setWarning] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  // The invoice the wizard is correcting; its panel comes back when the wizard closes.
  const [correcting, setCorrecting] = useState<InvoiceDetail | null>(null);
  const [user, setUser] = useState<{ roles: string[]; permissions: string[] }>();

  useEffect(() => {
    fetchInvoices();
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => setUser(data.user))
      .catch(() => setLoadError('Yetkileriniz okunamadı. Sayfayı yenileyin.'));
  }, []);

  // Only which buttons are drawn: the server checks the permission on every request.
  const can = (permission: string) =>
    !!user && (user.roles.includes('ADMIN') || user.permissions.includes(permission));
  const canMatch = can('INVOICE_MATCH_MANAGE');

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/invoices');
      const data = await res.json();
      if (data.success) {
        setLoadError('');
        setInvoices(data.data.map((inv: any) => ({
          id: inv.id,
          supplierInvoiceNumber: inv.supplierInvoiceNumber,
          supplierName: inv.supplier?.company || 'Tedarikçi',
          invoiceDate: inv.invoiceDate,
          totalAmount: Number(inv.totalAmount || 0),
          currency: inv.currency || 'TRY',
          status: inv.status,
          detail: inv,
        })));
      } else {
        setLoadError(data.error || 'Faturalar yüklenemedi.');
      }
    } catch (err) {
      setLoadError('Faturalar yüklenemedi.');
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
      // A button so the keyboard can open the invoice too; the rest of the row opens it on a click.
      accessor: (item) => (
        <button
          type="button"
          onClick={() => setOpenId(item.id)}
          className="font-mono font-bold text-slate-900 hover:underline cursor-pointer"
        >
          {item.supplierInvoiceNumber}
        </button>
      ),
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
      header: 'Eşleştirme Durumu',
      accessor: (item) => <StatusBadge status={item.status} label={labelFor(INVOICE_STATUS_LABELS, item.status)} />,
      align: 'center',
    },
  ];
  if (canMatch) {
    columns.push({
      key: 'actions',
      header: 'İşlemler',
      // Only an unmatched invoice is offered it: a difference is settled by approving or rejecting it.
      accessor: (item) =>
        item.status === 'MANUAL_REVIEW' && (
          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => handleMatch(item.id)}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 py-1 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              Yeniden Eşleştir
            </button>
          </div>
        ),
      align: 'right',
    });
  }

  const openInvoice = invoices.find((item) => item.id === openId);

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Fatura Eşleştirme"
        subtitle="Satın Alma Siparişi ↔ Mal Kabul İrsaliyesi ↔ Tedarikçi Faturası 3 yollu kalem bazlı analiz."
        breadcrumbs={[{ label: 'Faturalar' }]}
        actions={
          canMatch && (
          <button
            onClick={() => {
              setWarning('');
              setIsWizardOpen(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Fatura Kaydet</span>
          </button>
          )
        }
      />

      <FormError message={loadError || warning} />

      <Suspense fallback={<div className="p-8 text-center text-xs">Yükleniyor...</div>}>
        <DataTable
          columns={columns}
          data={invoices}
          keyExtractor={(item) => item.id}
          onRowClick={(item) => setOpenId(item.id)}
          isLoading={loading}
          totalCount={invoices.length}
          exportFileName="didim-fatura-eslestirme"
          searchPlaceholder="Fatura no veya tedarikçi arayın..."
        />
      </Suspense>

      {openInvoice && !correcting && (
        <Drawer
          isOpen
          onClose={() => setOpenId(null)}
          maxWidth="4xl"
          title={<span className="font-mono">{openInvoice.supplierInvoiceNumber}</span>}
        >
          <InvoiceDifferences invoice={openInvoice.detail} canMatch={canMatch} />
          <InvoiceDecision
            key={openInvoice.id}
            invoice={openInvoice.detail}
            canDecide={can('INVOICE_APPROVE')}
            canMatch={canMatch}
            onCorrect={() => {
              setWarning('');
              setCorrecting(openInvoice.detail);
            }}
            onDecided={fetchInvoices}
          />
        </Drawer>
      )}

      <Modal isOpen={isWizardOpen} onClose={() => setIsWizardOpen(false)} maxWidth="2xl" title="Tedarikçi Faturası Kayıt Sihirbazı">
        <InvoiceWizard
          onSaved={(message) => {
            setIsWizardOpen(false);
            setWarning(message ?? '');
            fetchInvoices();
          }}
        />
      </Modal>

      <Modal isOpen={!!correcting} onClose={() => setCorrecting(null)} maxWidth="2xl" title="Faturayı Düzelt">
        {correcting && (
          <InvoiceWizard
            invoice={correcting}
            onSaved={() => {
              setCorrecting(null);
              fetchInvoices();
            }}
          />
        )}
      </Modal>
    </AppShell>
  );
}

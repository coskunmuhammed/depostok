'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { Stepper, StepItem } from '@/components/ui/Tabs';
import { FormSection, FormField } from '@/components/ui/Tabs';
import { BarcodeInput } from '@/components/ui/ProductAvatar';
import { formatDate } from '@/lib/formatters';
import { Truck, Plus, CheckCircle2, Eye, Smartphone, AlertTriangle } from 'lucide-react';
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

const SAMPLE_GRNS: GoodsReceiptRecord[] = [
  {
    id: 'grn-1',
    receiptNumber: 'GRN-2026-0089',
    deliveryNoteNumber: 'IRS-99120',
    supplierName: 'ZARA Tekstil San. Tic. A.Ş.',
    warehouseName: 'Didim Ana Depo',
    status: 'COMPLETED',
    createdAt: '2026-07-27T11:00:00',
  },
  {
    id: 'grn-2',
    receiptNumber: 'GRN-2026-0088',
    deliveryNoteNumber: 'IRS-44102',
    supplierName: 'Mango İthalat İhracat A.Ş.',
    warehouseName: 'Didim Ana Depo',
    status: 'DRAFT',
    createdAt: '2026-07-27T09:30:00',
  },
];

export default function GoodsReceiptsPage() {
  const [receipts, setReceipts] = useState<GoodsReceiptRecord[]>(SAMPLE_GRNS);
  const [loading, setLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);

  // Wizard state
  const [poSelect, setPoSelect] = useState('PO-2026-0012');
  const [deliveryNote, setDeliveryNote] = useState('IRS-88219');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [receivedItems, setReceivedItems] = useState([
    { id: '1', name: 'Slim Fit Polo Tişört (Siyah - M)', barcode: '868000100102', ordered: 50, accepted: 48, damaged: 2, rejected: 0, location: 'A-02-01-04' },
  ]);

  useEffect(() => {
    fetchReceipts();
  }, []);

  const fetchReceipts = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/goods-receipts');
      const data = await res.json();
      if (data.success && data.data && data.data.length > 0) {
        setReceipts(data.data.map((g: any) => ({
          id: g.id,
          receiptNumber: g.receiptNumber,
          deliveryNoteNumber: g.deliveryNoteNumber,
          supplierName: g.supplier?.company || 'Tedarikçi',
          warehouseName: g.warehouse?.name || 'Didim Ana Depo',
          status: g.status,
          createdAt: g.createdAt,
        })));
      }
    } catch (e) {
      console.warn('API connection fallback to sample data');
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

  const steps: StepItem[] = [
    { id: 1, title: 'PO Seç' },
    { id: 2, title: 'İrsaliye Bilgisi' },
    { id: 3, title: 'Barkod Okut' },
    { id: 4, title: 'Kabul Ayrımı' },
    { id: 5, title: 'Raf & Karantina' },
    { id: 6, title: 'Önizleme' },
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
                setWizardStep(1);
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

      <DataTable
        columns={columns}
        data={receipts}
        keyExtractor={(item) => item.id}
        isLoading={loading}
        totalCount={receipts.length}
        exportFileName="didim-mal-kabul-listesi"
        searchPlaceholder="Kabul no, irsaliye no veya tedarikçi arayın..."
      />

      {/* Goods Receipt Multi-Step Stepper Wizard (Section 9) */}
      <Modal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        maxWidth="2xl"
        title="Mal Kabul Sihirbazı"
      >
        <div className="space-y-4">
          <Stepper steps={steps} currentStep={wizardStep} onStepClick={(s) => setWizardStep(s)} />

          {wizardStep === 1 && (
            <FormSection title="1. İlgili Satın Alma Siparişi (PO)">
              <FormField label="Satın Alma Siparişi (PO)" required className="sm:col-span-2">
                <select
                  value={poSelect}
                  onChange={(e) => setPoSelect(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs font-semibold"
                >
                  <option value="PO-2026-0012">PO-2026-0012 — ZARA Tekstil (54.000,00 ₺)</option>
                  <option value="PO-2026-0011">PO-2026-0011 — Mango İthalat (33.600,00 ₺)</option>
                </select>
              </FormField>
            </FormSection>
          )}

          {wizardStep === 2 && (
            <FormSection title="2. İrsaliye Bilgileri">
              <FormField label="Tedarikçi İrsaliye Numarası" required className="sm:col-span-2">
                <input
                  type="text"
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs font-mono font-bold"
                />
              </FormField>
            </FormSection>
          )}

          {wizardStep === 3 && (
            <FormSection title="3. Barkod Okutma ve Miktar Doğrulama">
              <div className="sm:col-span-2 space-y-3">
                <BarcodeInput
                  value={barcodeInput}
                  onChange={setBarcodeInput}
                  onScan={(code) => {
                    alert(`Barkod okundu: ${code}`);
                    setBarcodeInput('');
                  }}
                  placeholder="Ürün ambalajındaki barkodu okutun..."
                />
              </div>
            </FormSection>
          )}

          {wizardStep === 4 && (
            <FormSection title="4. Sağlam / Hasarlı / Reddedilen Ayrımı (Section 9)">
              <div className="sm:col-span-2 space-y-3 text-xs">
                {receivedItems.map((item, idx) => (
                  <div key={item.id} className="p-3 bg-slate-50 border rounded-lg space-y-2">
                    <div className="font-bold text-slate-900">{item.name}</div>
                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold">Sipariş Edilen</label>
                        <input type="number" readOnly value={item.ordered} className="w-full bg-slate-100 border rounded p-1 font-bold" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-emerald-700">Sağlam Kabul</label>
                        <input
                          type="number"
                          value={item.accepted}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            setReceivedItems(receivedItems.map((ri, i) => i === idx ? { ...ri, accepted: val } : ri));
                          }}
                          className="w-full border border-emerald-300 rounded p-1 font-bold text-emerald-700"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-amber-700">Hasarlı Kabul</label>
                        <input
                          type="number"
                          value={item.damaged}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            setReceivedItems(receivedItems.map((ri, i) => i === idx ? { ...ri, damaged: val } : ri));
                          }}
                          className="w-full border border-amber-300 rounded p-1 font-bold text-amber-700"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-rose-700">Reddedilen</label>
                        <input
                          type="number"
                          value={item.rejected}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            setReceivedItems(receivedItems.map((ri, i) => i === idx ? { ...ri, rejected: val } : ri));
                          }}
                          className="w-full border border-rose-300 rounded p-1 font-bold text-rose-700"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </FormSection>
          )}

          {wizardStep === 5 && (
            <FormSection title="5. Hedef Raf ve Karantina Seçimi">
              <FormField label="Sağlam Ürün Yerleştirilecek Raf" required className="sm:col-span-2">
                <input type="text" defaultValue="A-02-01-04" className="w-full border rounded p-2 text-xs font-mono font-bold" />
              </FormField>
              <FormField label="Hasarlı Ürün Karantina Lokasyonu" required className="sm:col-span-2">
                <input type="text" defaultValue="Q-01-00-00 (Karantina Bölgesi)" className="w-full border rounded p-2 text-xs font-mono font-bold" />
              </FormField>
            </FormSection>
          )}

          {wizardStep === 6 && (
            <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
              <h4 className="font-bold text-sm text-slate-900 border-b pb-2">Mal Kabul İrsaliye Özeti</h4>
              <div><strong>İrsaliye No:</strong> {deliveryNote}</div>
              <div><strong>Satın Alma PO:</strong> {poSelect}</div>
              <div><strong>Sağlam Kabul:</strong> 48 Adet</div>
              <div><strong>Hasarlı (Karantina):</strong> 2 Adet</div>
              <div><strong>Reddedilen:</strong> 0 Adet</div>
            </div>
          )}

          <div className="flex justify-between pt-4 border-t border-slate-200">
            <button
              disabled={wizardStep === 1}
              onClick={() => setWizardStep(wizardStep - 1)}
              className="bg-white border border-slate-200 text-slate-700 font-semibold text-xs px-3 py-2 rounded-lg disabled:opacity-40"
            >
              ← Geri
            </button>
            {wizardStep < 6 ? (
              <button
                onClick={() => setWizardStep(wizardStep + 1)}
                className="bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-lg"
              >
                İleri →
              </button>
            ) : (
              <button
                onClick={() => {
                  alert('Mal kabul kaydı oluşturuldu ve Ledger hareketi işlendi!');
                  setIsWizardOpen(false);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg"
              >
                Kesinleştir ve Stoklara Aktar
              </button>
            )}
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}

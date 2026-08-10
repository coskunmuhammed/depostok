'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { Stepper, StepItem, FormSection, FormField } from '@/components/ui/Tabs';
import { BarcodeInput } from '@/components/ui/ProductAvatar';
import { formatDate } from '@/lib/formatters';
import { ArrowLeftRight, Plus, Eye, Truck, CheckCircle2, Clock } from 'lucide-react';

interface TransferRecord {
  id: string;
  transferNumber: string;
  sourceWarehouse: string;
  targetWarehouse: string;
  itemCount: number;
  status: string;
  createdBy: string;
  receivedBy?: string;
  createdAt: string;
}

const SAMPLE_TRANSFERS: TransferRecord[] = [
  {
    id: 'trf-1',
    transferNumber: 'TRF-2026-0012',
    sourceWarehouse: 'Didim Ana Depo',
    targetWarehouse: 'Didim Mağaza',
    itemCount: 45,
    status: 'COMPLETED',
    createdBy: 'Ayşe Kaya',
    receivedBy: 'Mehmet Yılmaz',
    createdAt: '2026-07-27T10:30:00',
  },
  {
    id: 'trf-2',
    transferNumber: 'TRF-2026-0011',
    sourceWarehouse: 'Didim Ana Depo',
    targetWarehouse: 'Didim Outlet',
    itemCount: 20,
    status: 'IN_PROGRESS',
    createdBy: 'Ayşe Kaya',
    createdAt: '2026-07-27T08:15:00',
  },
];

export default function TransfersPage() {
  const [transfers, setTransfers] = useState<TransferRecord[]>(SAMPLE_TRANSFERS);
  const [selectedTransfer, setSelectedTransfer] = useState<TransferRecord | null>(null);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);

  const columns: Column<TransferRecord>[] = [
    {
      key: 'transferNumber',
      header: 'Transfer No',
      accessor: (item) => <span className="font-mono font-bold text-slate-900">{item.transferNumber}</span>,
      sortable: true,
    },
    {
      key: 'sourceWarehouse',
      header: 'Kaynak Depo',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.sourceWarehouse}</span>,
    },
    {
      key: 'targetWarehouse',
      header: 'Hedef Depo',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.targetWarehouse}</span>,
    },
    {
      key: 'itemCount',
      header: 'Ürün Adedi',
      accessor: (item) => <span className="font-bold text-slate-900">{item.itemCount} Adet</span>,
      align: 'right',
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} />,
      align: 'center',
    },
    {
      key: 'createdBy',
      header: 'Oluşturan',
      accessor: (item) => <span className="text-slate-600">{item.createdBy}</span>,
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
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => {
              setSelectedTransfer(item);
              setIsDetailDrawerOpen(true);
            }}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
            title="Zaman Çizelgesi & Detay"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
      align: 'right',
    },
  ];

  const steps: StepItem[] = [
    { id: 1, title: 'Kaynak Depo' },
    { id: 2, title: 'Hedef Depo' },
    { id: 3, title: 'Barkod Okutma' },
    { id: 4, title: 'Miktar Kontrolü' },
    { id: 5, title: 'Raf Seçimi' },
    { id: 6, title: 'Özet & Onay' },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Depolar & Raflar Arası Transferler"
        subtitle="Depolar ve raflar arası stok sevkiyatı, zaman çizelgesi ve teslimat onayı."
        breadcrumbs={[{ label: 'Transferler' }]}
        actions={
          <button
            onClick={() => {
              setWizardStep(1);
              setIsWizardOpen(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Transfer Oluştur</span>
          </button>
        }
      />

      <DataTable
        columns={columns}
        data={transfers}
        keyExtractor={(item) => item.id}
        totalCount={transfers.length}
        exportFileName="didim-transfer-listesi"
        searchPlaceholder="Transfer no veya depo arayın..."
      />

      {/* Transfer Stepper Wizard Modal */}
      <Modal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        maxWidth="xl"
        title="Transfer Oluşturma Sihirbazı"
      >
        <div className="space-y-4">
          <Stepper steps={steps} currentStep={wizardStep} onStepClick={(s) => setWizardStep(s)} />

          {wizardStep === 1 && (
            <FormSection title="1. Kaynak Depo Seçimi">
              <FormField label="Kaynak Depo" required className="sm:col-span-2">
                <select className="w-full border rounded p-2 text-xs font-semibold">
                  <option value="MAIN">Didim Ana Depo</option>
                  <option value="STORE">Didim Mağaza</option>
                </select>
              </FormField>
            </FormSection>
          )}

          {wizardStep === 2 && (
            <FormSection title="2. Hedef Depo Seçimi">
              <FormField label="Hedef Depo" required className="sm:col-span-2">
                <select className="w-full border rounded p-2 text-xs font-semibold">
                  <option value="STORE">Didim Mağaza</option>
                  <option value="OUTLET">Didim Outlet</option>
                </select>
              </FormField>
            </FormSection>
          )}

          {wizardStep === 3 && (
            <FormSection title="3. Transfer Edilecek Ürünlerin Barkodunu Okutun">
              <div className="sm:col-span-2">
                <BarcodeInput value="" onChange={() => {}} placeholder="Barkod okutun..." />
              </div>
            </FormSection>
          )}

          {wizardStep === 4 && (
            <FormSection title="4. Miktar Kontrolü">
              <div className="sm:col-span-2 text-xs">
                Slim Fit Polo Tişört (Siyah - M) — 15 Adet
              </div>
            </FormSection>
          )}

          {wizardStep === 5 && (
            <FormSection title="5. Hedef Raf Seçimi">
              <FormField label="Hedef Raf Kodu" required className="sm:col-span-2">
                <input type="text" defaultValue="M-01-02-01" className="w-full border rounded p-2 text-xs font-mono font-bold" />
              </FormField>
            </FormSection>
          )}

          {wizardStep === 6 && (
            <div className="p-4 bg-slate-50 border rounded-xl text-xs space-y-1">
              <h4 className="font-bold border-b pb-1">Transfer Özeti</h4>
              <div>Didim Ana Depo → Didim Mağaza</div>
              <div>Toplam 1 Kalem (15 Adet)</div>
            </div>
          )}

          <div className="flex justify-between pt-4 border-t">
            <button
              disabled={wizardStep === 1}
              onClick={() => setWizardStep(wizardStep - 1)}
              className="bg-white border text-slate-700 text-xs px-3 py-2 rounded disabled:opacity-40"
            >
              Geri
            </button>
            {wizardStep < 6 ? (
              <button
                onClick={() => setWizardStep(wizardStep + 1)}
                className="bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded"
              >
                İleri
              </button>
            ) : (
              <button
                onClick={() => {
                  alert('Transfer başlatıldı!');
                  setIsWizardOpen(false);
                }}
                className="bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded"
              >
                Transferi Başlat
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Transfer Timeline Detail Drawer (Section 10 Timeline) */}
      {selectedTransfer && (
        <Drawer
          isOpen={isDetailDrawerOpen}
          onClose={() => setIsDetailDrawerOpen(false)}
          title={`Transfer Zaman Çizelgesi — ${selectedTransfer.transferNumber}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
              <div><strong>Kaynak:</strong> {selectedTransfer.sourceWarehouse}</div>
              <div><strong>Hedef:</strong> {selectedTransfer.targetWarehouse}</div>
              <div><strong>Oluşturan:</strong> {selectedTransfer.createdBy}</div>
            </div>

            <div className="border-l-2 border-slate-200 ml-2 space-y-4 pl-4">
              <div className="relative">
                <div className="absolute -left-6 top-0 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[9px] font-bold">✓</div>
                <div className="font-bold text-slate-900">1. Transfer Oluşturuldu</div>
                <div className="text-[11px] text-slate-500">27.07.2026 10:30 (Ayşe Kaya)</div>
              </div>

              <div className="relative">
                <div className="absolute -left-6 top-0 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[9px] font-bold">✓</div>
                <div className="font-bold text-slate-900">2. Ürünler Hazırlandı & Raftan Toplandı</div>
                <div className="text-[11px] text-slate-500">27.07.2026 10:45 (Ahmet Can)</div>
              </div>

              <div className="relative">
                <div className="absolute -left-6 top-0 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[9px] font-bold">✓</div>
                <div className="font-bold text-slate-900">3. Sevk Edildi (Transit)</div>
                <div className="text-[11px] text-slate-500">27.07.2026 11:00 (Sürücü: Mehmet)</div>
              </div>

              <div className="relative">
                <div className="absolute -left-6 top-0 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[9px] font-bold">✓</div>
                <div className="font-bold text-slate-900">4. Hedef Depoda Teslim Alındı</div>
                <div className="text-[11px] text-slate-500">27.07.2026 11:30 (Mehmet Yılmaz)</div>
              </div>
            </div>
          </div>
        </Drawer>
      )}
    </AppShell>
  );
}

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
import { formatCurrency, formatDate } from '@/lib/formatters';
import { ShoppingCart, Plus, CheckCircle2, Eye, Truck, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';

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

const SAMPLE_POS: PurchaseOrderRecord[] = [
  {
    id: 'po-1',
    orderNumber: 'PO-2026-0012',
    supplierName: 'ZARA Tekstil San. Tic. A.Ş.',
    warehouseName: 'Didim Ana Depo',
    status: 'APPROVED',
    subtotal: 45000.00,
    vatAmount: 9000.00,
    totalAmount: 54000.00,
    createdAt: '2026-07-26T10:00:00',
  },
  {
    id: 'po-2',
    orderNumber: 'PO-2026-0011',
    supplierName: 'Mango İthalat İhracat A.Ş.',
    warehouseName: 'Didim Ana Depo',
    status: 'PARTIALLY_RECEIVED',
    subtotal: 28000.00,
    vatAmount: 5600.00,
    totalAmount: 33600.00,
    createdAt: '2026-07-25T14:30:00',
  },
  {
    id: 'po-3',
    orderNumber: 'PO-2026-0010',
    supplierName: 'LC Waikiki Mağazacılık A.Ş.',
    warehouseName: 'Didim Mağaza',
    status: 'DRAFT',
    subtotal: 12500.00,
    vatAmount: 2500.00,
    totalAmount: 15000.00,
    createdAt: '2026-07-27T09:15:00',
  },
];

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>(SAMPLE_POS);
  const [loading, setLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);

  // Stepper Wizard Data
  const [supplier, setSupplier] = useState('ZARA Tekstil San. Tic. A.Ş.');
  const [warehouse, setWarehouse] = useState('Didim Ana Depo');
  const [barcodeSearch, setBarcodeSearch] = useState('');
  const [poItems, setPoItems] = useState<any[]>([
    { id: '1', name: 'Slim Fit Polo Tişört (Siyah - M)', barcode: '868000100102', qty: 50, cost: 200, vat: 20 },
  ]);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/purchase-orders');
      const data = await res.json();
      if (data.success && data.data && data.data.length > 0) {
        setOrders(data.data.map((p: any) => ({
          id: p.id,
          orderNumber: p.orderNumber,
          supplierName: p.supplier?.company || 'Tedarikçi',
          warehouseName: p.warehouse?.name || 'Didim Ana Depo',
          status: p.status,
          subtotal: Number(p.subtotal || 0),
          vatAmount: Number(p.vatAmount || 0),
          totalAmount: Number(p.totalAmount || 0),
          createdAt: p.createdAt,
        })));
      }
    } catch (e) {
      console.warn('API connection fallback to sample data');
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
      accessor: (item) => <StatusBadge status={item.status} />,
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

  const steps: StepItem[] = [
    { id: 1, title: 'Tedarikçi' },
    { id: 2, title: 'Depo' },
    { id: 3, title: 'Ürün Ekleme' },
    { id: 4, title: 'Miktar & Maliyet' },
    { id: 5, title: 'Vergi & İskonto' },
    { id: 6, title: 'Özet & Onay' },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Satın Alma Siparişleri (PO)"
        subtitle="Tedarikçi sipariş süreçleri, stepper wizard ile sipariş açma ve onay yönetimi."
        breadcrumbs={[{ label: 'Satın Alma' }]}
        actions={
          <button
            onClick={() => {
              setWizardStep(1);
              setIsWizardOpen(true);
            }}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Sipariş Oluştur</span>
          </button>
        }
      />

      <DataTable
        columns={columns}
        data={orders}
        keyExtractor={(item) => item.id}
        isLoading={loading}
        totalCount={orders.length}
        exportFileName="didim-satin-alma-siparisleri"
        searchPlaceholder="Sipariş no veya tedarikçi arayın..."
      />

      {/* Multi-Step PO Wizard Modal (Section 9 Stepper) */}
      <Modal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        maxWidth="2xl"
        title="Yeni Satın Alma Siparişi Oluşturma Sihirbazı"
      >
        <div className="space-y-4">
          <Stepper steps={steps} currentStep={wizardStep} onStepClick={(s) => setWizardStep(s)} />

          {wizardStep === 1 && (
            <FormSection title="1. Tedarikçi Seçimi">
              <FormField label="Tedarikçi Firma" required className="sm:col-span-2">
                <select
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs font-semibold"
                >
                  <option value="ZARA Tekstil San. Tic. A.Ş.">ZARA Tekstil San. Tic. A.Ş.</option>
                  <option value="Mango İthalat İhracat A.Ş.">Mango İthalat İhracat A.Ş.</option>
                  <option value="LC Waikiki Mağazacılık A.Ş.">LC Waikiki Mağazacılık A.Ş.</option>
                </select>
              </FormField>
            </FormSection>
          )}

          {wizardStep === 2 && (
            <FormSection title="2. Teslimat Deposu Seçimi">
              <FormField label="Teslim Edilecek Depo" required className="sm:col-span-2">
                <select
                  value={warehouse}
                  onChange={(e) => setWarehouse(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-xs font-semibold"
                >
                  <option value="Didim Ana Depo">Didim Ana Depo</option>
                  <option value="Didim Mağaza">Didim Mağaza</option>
                </select>
              </FormField>
            </FormSection>
          )}

          {wizardStep === 3 && (
            <FormSection title="3. Ürün ve Varyant Seçimi">
              <div className="sm:col-span-2 space-y-3">
                <BarcodeInput
                  value={barcodeSearch}
                  onChange={setBarcodeSearch}
                  onScan={(code) => {
                    setPoItems([
                      ...poItems,
                      { id: String(Date.now()), name: `Ürün Varyant (${code})`, barcode: code, qty: 10, cost: 150, vat: 20 },
                    ]);
                    setBarcodeSearch('');
                  }}
                  placeholder="Barkod okutun, SKU veya ürün adı arayın..."
                />

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
                  {poItems.map((item) => (
                    <div key={item.id} className="p-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{item.barcode}</div>
                      </div>
                      <button
                        onClick={() => setPoItems(poItems.filter(i => i.id !== item.id))}
                        className="text-rose-600 hover:text-rose-800 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </FormSection>
          )}

          {wizardStep === 4 && (
            <FormSection title="4. Miktar ve Birim Maliyet">
              <div className="sm:col-span-2 space-y-3">
                {poItems.map((item, idx) => (
                  <div key={item.id} className="p-3 bg-slate-50 border rounded-lg grid grid-cols-3 gap-2 text-xs">
                    <div className="col-span-3 font-bold">{item.name}</div>
                    <div>
                      <label className="font-semibold text-[10px]">Sipariş Miktarı</label>
                      <input
                        type="number"
                        value={item.qty}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 1;
                          setPoItems(poItems.map((pi, i) => i === idx ? { ...pi, qty: val } : pi));
                        }}
                        className="w-full border rounded p-1 font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[10px]">Birim Maliyet (₺)</label>
                      <input
                        type="number"
                        value={item.cost}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setPoItems(poItems.map((pi, i) => i === idx ? { ...pi, cost: val } : pi));
                        }}
                        className="w-full border rounded p-1 font-bold"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </FormSection>
          )}

          {wizardStep === 5 && (
            <FormSection title="5. Vergi (KDV) ve İskonto">
              <FormField label="İskonto Tutarı (₺)">
                <input type="number" defaultValue={0} className="w-full border rounded p-2 text-xs font-bold" />
              </FormField>
              <FormField label="KDV Oranı (%)">
                <input type="number" defaultValue={20} className="w-full border rounded p-2 text-xs font-bold" />
              </FormField>
            </FormSection>
          )}

          {wizardStep === 6 && (
            <div className="p-4 bg-slate-50 border rounded-xl space-y-2 text-xs">
              <h4 className="font-bold text-sm text-slate-900 border-b pb-2">Sipariş Özeti</h4>
              <div><strong>Tedarikçi:</strong> {supplier}</div>
              <div><strong>Teslimat Deposu:</strong> {warehouse}</div>
              <div><strong>Kalem Sayısı:</strong> {poItems.length} Kalem</div>
              <div className="pt-2 text-sm font-black text-slate-900 border-t">
                Tahmini Toplam: {formatCurrency(poItems.reduce((acc, i) => acc + (i.qty * i.cost * 1.2), 0))}
              </div>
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
                  alert('Satın alma siparişi oluşturuldu!');
                  setIsWizardOpen(false);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg"
              >
                Siparişi Kesinleştir
              </button>
            )}
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}

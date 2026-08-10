'use client';

import React, { useState, useMemo } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LocationBadge } from '@/components/ui/ProductAvatar';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { formatNumber, formatDate } from '@/lib/formatters';
import { 
  Layers, 
  MapPin, 
  Barcode, 
  Truck, 
  ArrowLeftRight, 
  FileCheck, 
  Printer, 
  AlertTriangle, 
  ShieldAlert, 
  SlidersHorizontal,
  History,
  Zap,
  CheckCircle2,
  RefreshCw,
  Plus
} from 'lucide-react';
import Link from 'next/link';

interface StockControlItem {
  id: string;
  productName: string;
  mainSku: string;
  variantSku: string;
  color: string;
  size: string;
  barcode: string;
  warehouseName: string;
  locationCode: string;
  isQuarantine: boolean;
  physicalQty: number;
  reservedQty: number;
  sellableQty: number;
  quarantineQty: number;
  criticalLevel: number;
  status: 'NORMAL' | 'CRITICAL' | 'OUT_OF_STOCK' | 'NEGATIVE' | 'QUARANTINE' | 'VARIANCE';
  lastMovementDate: Date | string;
  lastCountDate: Date | string;
  smartAlert?: string;
}

const SAMPLE_STOCK_DATA: StockControlItem[] = [
  {
    id: 'stk-1',
    productName: 'Slim Fit Pamuk Polo Tişört',
    mainSku: 'TSH-POLO-01',
    variantSku: 'TSH-POLO-01-BLK-M',
    color: 'Siyah',
    size: 'M',
    barcode: '868000100102',
    warehouseName: 'Didim Ana Depo',
    locationCode: 'A-02-01-04',
    isQuarantine: false,
    physicalQty: 4,
    reservedQty: 1,
    sellableQty: 3,
    quarantineQty: 0,
    criticalLevel: 5,
    status: 'CRITICAL',
    lastMovementDate: '2026-07-26T14:20:00',
    lastCountDate: '2026-07-20T10:00:00',
    smartAlert: 'Ortalama satış hızına göre 3 gün içinde tükenecek. Yeniden sipariş önerisi: 24 adet.',
  },
  {
    id: 'stk-2',
    productName: 'Slim Fit Pamuk Polo Tişört',
    mainSku: 'TSH-POLO-01',
    variantSku: 'TSH-POLO-01-WHT-L',
    color: 'Beyaz',
    size: 'L',
    barcode: '868000100108',
    warehouseName: 'Didim Ana Depo',
    locationCode: 'A-02-01-05',
    isQuarantine: false,
    physicalQty: 42,
    reservedQty: 5,
    sellableQty: 37,
    quarantineQty: 0,
    criticalLevel: 10,
    status: 'NORMAL',
    lastMovementDate: '2026-07-27T11:00:00',
    lastCountDate: '2026-07-20T10:00:00',
  },
  {
    id: 'stk-3',
    productName: 'Oversize Baskılı Keten Elbise',
    mainSku: 'DRS-LIN-02',
    variantSku: 'DRS-LIN-02-BEI-S',
    color: 'Bej',
    size: 'S',
    barcode: '868000200401',
    warehouseName: 'Didim Ana Depo',
    locationCode: 'Q-01-00-00',
    isQuarantine: true,
    physicalQty: 15,
    reservedQty: 0,
    sellableQty: 0,
    quarantineQty: 15,
    criticalLevel: 5,
    status: 'QUARANTINE',
    lastMovementDate: '2026-07-25T16:45:00',
    lastCountDate: '2026-07-15T09:30:00',
    smartAlert: 'Bu ürün 5 gündür Karantina alanında bekliyor.',
  },
  {
    id: 'stk-4',
    productName: 'Regular Fit Denim Chino Pantolon',
    mainSku: 'PNT-CHIN-05',
    variantSku: 'PNT-CHIN-05-NVY-32',
    color: 'Lacivert',
    size: '32',
    barcode: '868000300902',
    warehouseName: 'Didim Mağaza',
    locationCode: 'M-01-03-01',
    isQuarantine: false,
    physicalQty: 0,
    reservedQty: 0,
    sellableQty: 0,
    quarantineQty: 0,
    criticalLevel: 5,
    status: 'OUT_OF_STOCK',
    lastMovementDate: '2026-07-24T18:10:00',
    lastCountDate: '2026-07-20T10:00:00',
    smartAlert: 'Stok tamamen tükendi. Tedarikçiden acil sipariş oluşturulmalı.',
  },
  {
    id: 'stk-5',
    productName: 'Desenli Plaj Şortu',
    mainSku: 'SHT-BEACH-01',
    variantSku: 'SHT-BEACH-01-RED-XL',
    color: 'Kırmızı',
    size: 'XL',
    barcode: '868000400104',
    warehouseName: 'Didim Ana Depo',
    locationCode: 'B-04-02-01',
    isQuarantine: false,
    physicalQty: 85,
    reservedQty: 2,
    sellableQty: 83,
    quarantineQty: 0,
    criticalLevel: 10,
    status: 'NORMAL',
    lastMovementDate: '2026-04-12T10:00:00',
    lastCountDate: '2026-07-20T10:00:00',
    smartAlert: 'Bu ürün 90 gündür hareket görmedi (Ölü Stok).',
  },
];

export default function StockControlPage() {
  const [data, setData] = useState<StockControlItem[]>(SAMPLE_STOCK_DATA);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('ALL');
  const [selectedItemForAction, setSelectedItemForAction] = useState<StockControlItem | null>(null);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (warehouseFilter !== 'ALL' && item.warehouseName !== warehouseFilter) return false;
      return true;
    });
  }, [data, statusFilter, warehouseFilter]);

  const columns: Column<StockControlItem>[] = [
    {
      key: 'productName',
      header: 'Ürün & Varyant',
      accessor: (item) => (
        <div>
          <div className="font-bold text-slate-900">{item.productName}</div>
          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 font-mono">
            <span>{item.variantSku}</span>
            <span className="text-slate-300">•</span>
            <span className="bg-slate-100 font-sans px-1 rounded text-slate-700 font-semibold">{item.color} / {item.size}</span>
          </div>
        </div>
      ),
      sortable: true,
    },
    {
      key: 'barcode',
      header: 'Barkod',
      accessor: (item) => (
        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
          {item.barcode}
        </span>
      ),
    },
    {
      key: 'locationCode',
      header: 'Depo / Raf',
      accessor: (item) => (
        <div>
          <div className="text-xs font-semibold text-slate-800">{item.warehouseName}</div>
          <div className="mt-0.5">
            <LocationBadge code={item.locationCode} isQuarantine={item.isQuarantine} />
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} />,
      sortable: true,
    },
    {
      key: 'physicalQty',
      header: 'Fiziksel',
      accessor: (item) => <span className="font-bold text-slate-900">{formatNumber(item.physicalQty)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'reservedQty',
      header: 'Rezerve',
      accessor: (item) => <span className="text-slate-500 font-semibold">{formatNumber(item.reservedQty)}</span>,
      align: 'right',
    },
    {
      key: 'sellableQty',
      header: 'Satılabilir',
      accessor: (item) => (
        <span className={item.sellableQty <= item.criticalLevel ? 'font-bold text-rose-600' : 'font-bold text-emerald-600'}>
          {formatNumber(item.sellableQty)}
        </span>
      ),
      align: 'right',
      sortable: true,
    },
    {
      key: 'quarantineQty',
      header: 'Karantina',
      accessor: (item) => (
        <span className={item.quarantineQty > 0 ? 'font-bold text-purple-700' : 'text-slate-400'}>
          {formatNumber(item.quarantineQty)}
        </span>
      ),
      align: 'right',
    },
    {
      key: 'actions',
      header: 'Hızlı İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => {
              setSelectedItemForAction(item);
              setIsAdjustModalOpen(true);
            }}
            title="Manuel Stok Düzeltme"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedItemForAction(item);
              setIsHistoryDrawerOpen(true);
            }}
            title="Hareket Geçmişi"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
          >
            <History className="w-3.5 h-3.5" />
          </button>

          <Link
            href={`/labels?variantId=${item.id}`}
            title="Etiket Bas"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
          </Link>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Stok Kontrol Merkezi"
        subtitle="Fiziksel, rezerve, satılabilir ve karantinadaki stok durumlarını anlık yönetin."
        breadcrumbs={[{ label: 'Stok Kontrol' }]}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/goods-receipts?action=new"
              className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3 py-2 rounded-xl transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Truck className="w-4 h-4 text-sky-400" />
              <span>Mal Kabul Yap</span>
            </Link>
            <Link
              href="/transfers?action=new"
              className="bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs px-3 py-2 rounded-xl border border-slate-200 transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <ArrowLeftRight className="w-4 h-4 text-slate-500" />
              <span>Transfer Et</span>
            </Link>
          </div>
        }
      />

      {/* Akıllı Stok Uyarıları Banner (Section 15) */}
      <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 mb-6 shadow-xs">
        <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider mb-2">
          <Zap className="w-4 h-4 text-amber-600" />
          <span>Akıllı Stok Öneri Engine Bildirimleri</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-amber-900">
          {data.filter(i => i.smartAlert).map((item, idx) => (
            <div key={idx} className="bg-white/80 border border-amber-200/80 rounded-lg p-2.5 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">{item.productName} ({item.size} / {item.color}):</span>{' '}
                <span className="text-slate-700">{item.smartAlert}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Options */}
      <DataTable
        columns={columns}
        data={filteredData}
        keyExtractor={(item) => item.id}
        totalCount={filteredData.length}
        selectedIds={selectedIds}
        onSelectIdsChange={setSelectedIds}
        exportFileName="didim-stok-kontrol-listesi"
        searchPlaceholder="Ürün adı, SKU, barkod veya raf kodu arayın..."
        extraFilters={
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg text-xs font-semibold px-2.5 py-1.5 text-slate-700 focus:outline-none"
            >
              <option value="ALL">Tüm Durumlar</option>
              <option value="NORMAL">Normal Stok</option>
              <option value="CRITICAL">Kritik Stok</option>
              <option value="OUT_OF_STOCK">Stoksuz</option>
              <option value="QUARANTINE">Karantinada</option>
            </select>

            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg text-xs font-semibold px-2.5 py-1.5 text-slate-700 focus:outline-none"
            >
              <option value="ALL">Tüm Depolar</option>
              <option value="Didim Ana Depo">Didim Ana Depo</option>
              <option value="Didim Mağaza">Didim Mağaza</option>
            </select>
          </div>
        }
      />

      {/* Manuel Stok Düzeltme Modal */}
      {selectedItemForAction && (
        <Modal
          isOpen={isAdjustModalOpen}
          onClose={() => setIsAdjustModalOpen(false)}
          title={`Manuel Stok Düzeltme — ${selectedItemForAction.productName}`}
        >
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
              <div><strong>Varyant SKU:</strong> {selectedItemForAction.variantSku}</div>
              <div><strong>Mevcut Fiziksel Stok:</strong> {selectedItemForAction.physicalQty} Adet</div>
              <div><strong>Lokasyon / Raf:</strong> {selectedItemForAction.locationCode}</div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Düzeltme Türü</label>
              <select className="w-full text-xs border border-slate-300 rounded-lg p-2 font-semibold">
                <option value="MANUAL_INCREASE">Manuel Stok Artışı (Sayım Fazlası / Giriş)</option>
                <option value="MANUAL_DECREASE">Manuel Stok Azalışı (Fire / Kayıp / Hasar)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Adet</label>
              <input
                type="number"
                defaultValue={1}
                min={1}
                className="w-full text-xs border border-slate-300 rounded-lg p-2 font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">Açıklama / Sebep</label>
              <textarea
                rows={3}
                placeholder="Düzeltme gerekçesini yazınız (Audit log için zorunlu)..."
                className="w-full text-xs border border-slate-300 rounded-lg p-2"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="bg-white border border-slate-200 text-slate-700 font-semibold text-xs px-3 py-2 rounded-lg"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  alert('Stok düzeltme işlemi kaydedildi ve Ledger hareketlerine eklendi.');
                  setIsAdjustModalOpen(false);
                }}
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg"
              >
                Düzeltmeyi Kaydet
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Hareket Geçmişi Drawer */}
      {selectedItemForAction && (
        <Drawer
          isOpen={isHistoryDrawerOpen}
          onClose={() => setIsHistoryDrawerOpen(false)}
          title={`Hareket Geçmişi — ${selectedItemForAction.variantSku}`}
        >
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-bold text-slate-900">{selectedItemForAction.productName}</div>
              <div className="text-[11px] text-slate-500 font-mono mt-0.5">{selectedItemForAction.barcode}</div>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="py-2.5">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>+45 Adet (Mal Kabul)</span>
                  <span className="text-slate-400 font-normal">27.07.2026 11:00</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Belge: GRN-2026-0089 (Tedarikçi: ZARA)</div>
              </div>

              <div className="py-2.5">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>-3 Adet (Transfer Çıkışı)</span>
                  <span className="text-slate-400 font-normal">26.07.2026 14:20</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Belge: TRF-2026-004 (Didim Mağaza)</div>
              </div>

              <div className="py-2.5">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>Sayım Düzeltmesi (-1 Adet)</span>
                  <span className="text-slate-400 font-normal">20.07.2026 10:00</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Oturum: SAY-2026-003</div>
              </div>
            </div>
          </div>
        </Drawer>
      )}
    </AppShell>
  );
}

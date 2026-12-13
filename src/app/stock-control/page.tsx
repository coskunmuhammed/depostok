'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { api, newRequestKey } from '@/lib/client/api';
import { useApi, matchesSearch } from '@/lib/client/use-api';
import { FormError } from '@/components/ui/FormError';
import { MOVEMENT_LABELS, STATUS_LABELS } from '@/lib/movement-labels';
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
  Truck, 
  ArrowLeftRight, 
  Printer, 
  AlertTriangle, 
  SlidersHorizontal,
  History,
  Zap,
} from 'lucide-react';
import Link from 'next/link';

interface StockControlItem {
  id: string;
  productName: string;
  variantId: string;
  variantSku: string;
  color: string;
  size: string;
  barcode: string;
  warehouseName: string;
  locationId: string;
  locationCode: string;
  isQuarantine: boolean;
  physicalQty: number;
  reservedQty: number;
  sellableQty: number;
  quarantineQty: number;
  criticalLevel: number;
  status: 'NORMAL' | 'CRITICAL' | 'OUT_OF_STOCK' | 'NEGATIVE' | 'QUARANTINE';
}

function toItem(balance: any): StockControlItem {
  const { variant, location, quantity, reservedQty } = balance;
  const isQuarantine = location.isQuarantine || location.locationPurpose === 'QUARANTINE';
  const sellableQty = !isQuarantine && location.isSellable ? quantity - reservedQty : 0;
  const criticalLevel = variant.product.criticalStockLevel;
  const status =
    quantity < 0 ? 'NEGATIVE'
    : quantity === 0 ? 'OUT_OF_STOCK'
    : isQuarantine ? 'QUARANTINE'
    : sellableQty <= criticalLevel ? 'CRITICAL'
    : 'NORMAL';
  return {
    id: balance.id,
    productName: variant.product.name,
    variantId: variant.id,
    variantSku: variant.variantSku,
    color: variant.color,
    size: variant.size,
    barcode: variant.barcodes[0]?.code || '-',
    warehouseName: location.warehouse.name,
    locationId: location.id,
    locationCode: location.code,
    isQuarantine,
    physicalQty: quantity,
    reservedQty,
    sellableQty,
    quarantineQty: isQuarantine ? quantity : 0,
    criticalLevel,
    status,
  };
}

export default function StockControlPage() {
  const balances = useApi<any[]>('/api/v1/stock/balances');
  const alerts = useApi<any[]>('/api/v1/stock/alerts');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);

  // Dashboard cards link here with ?status=.
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('status');
    if (status) setStatusFilter(status === 'SELLABLE' ? 'ALL' : status);
  }, []);

  const data = useMemo(
    () => (balances.data || []).filter((b) => !b.variant.product.isDeleted).map(toItem),
    [balances.data]
  );
  const warehouses = Array.from(new Set(data.map((i) => i.warehouseName)));
  const filteredData = data.filter(
    (item) =>
      (statusFilter === 'ALL' || item.status === statusFilter) &&
      (warehouseFilter === 'ALL' || item.warehouseName === warehouseFilter) &&
      matchesSearch(search, item.productName, item.variantSku, item.barcode, item.locationCode)
  );
  const criticalAlerts = (alerts.data || []).filter((a) => a.alertType === 'CRITICAL_STOCK').slice(0, 6);
  const adjusting = data.find((i) => i.id === adjustingId);
  const historyItem = data.find((i) => i.id === historyId);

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
      accessor: (item) => <StatusBadge status={item.status} label={STATUS_LABELS[item.status]} />,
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
              setAdjustingId(item.id);
            }}
            title="Manuel Stok Düzeltme"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setHistoryId(item.id);
            }}
            title="Hareket Geçmişi"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
          >
            <History className="w-3.5 h-3.5" />
          </button>

          <Link
            href={`/labels?variantId=${item.variantId}`}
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
    <AppShell>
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

      {criticalAlerts.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 mb-6 shadow-xs">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider mb-2">
            <Zap className="w-4 h-4 text-amber-600" />
            <span>Akıllı Stok Öneri Motoru Bildirimleri</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-amber-900">
            {criticalAlerts.map((alert) => (
              <div key={alert.variantId} className="bg-white/80 border border-amber-200/80 rounded-lg p-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">{alert.productName} ({alert.variantSku}):</span>{' '}
                  <span className="text-slate-700">{alert.explanation}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <FormError message={balances.error} />
      {/* Filter Options */}
      <DataTable
        columns={columns}
        data={filteredData}
        isLoading={balances.isLoading && !balances.data}
        onSearchChange={setSearch}
        keyExtractor={(item) => item.id}
        selectedIds={selectedIds}
        onSelectIdsChange={setSelectedIds}
        exportFileName="didim-stok-kontrol-listesi"
        searchPlaceholder="Ürün adı, SKU, barkod veya raf kodu arayın (Enter)"
        extraFilters={
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg text-xs font-semibold px-2.5 py-1.5 text-slate-700 focus:outline-none"
            >
              <option value="ALL">Tüm Durumlar</option>
              <option value="NEGATIVE">Eksi Stok</option>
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
              {warehouses.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
        }
      />

      {adjusting && (
        <AdjustModal
          item={adjusting}
          onClose={() => setAdjustingId(null)}
          onSaved={() => {
            balances.reload();
            alerts.reload();
          }}
        />
      )}

      {historyItem && (
        <HistoryDrawer
          item={historyItem}
          onClose={() => setHistoryId(null)}
          onChanged={() => {
            balances.reload();
            alerts.reload();
          }}
        />
      )}
    </AppShell>
  );
}

function AdjustModal({ item, onClose, onSaved }: { item: StockControlItem; onClose: () => void; onSaved: () => void }) {
  const [adjustmentType, setAdjustmentType] = useState('MANUAL_INCREASE');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // One key per opened form, so a resent submit cannot move the stock twice.
  const [requestKey] = useState(() => newRequestKey('ADJ'));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      await api('/api/v1/stock/adjust', {
        method: 'POST',
        headers: { 'x-idempotency-key': requestKey },
        body: JSON.stringify({
          variantId: item.variantId,
          locationId: item.locationId,
          adjustmentType,
          quantity: Number(quantity),
          reason,
        }),
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={`Manuel Stok Düzeltme — ${item.productName}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
          <div><strong>Varyant SKU:</strong> {item.variantSku}</div>
          <div><strong>Mevcut Fiziksel Stok:</strong> {item.physicalQty} Adet</div>
          <div><strong>Lokasyon / Raf:</strong> {item.warehouseName} · {item.locationCode}</div>
        </div>

        <label className="block space-y-1">
          <span className="block text-xs font-bold text-slate-700">Düzeltme Türü</span>
          <select value={adjustmentType} onChange={(e) => setAdjustmentType(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg p-2 font-semibold">
            <option value="MANUAL_INCREASE">Manuel Stok Artışı (Sayım Fazlası / Giriş)</option>
            <option value="MANUAL_DECREASE">Manuel Stok Azalışı (Fire / Kayıp / Hasar)</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="block text-xs font-bold text-slate-700">Adet</span>
          <input type="number" required min={1} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg p-2 font-bold" />
        </label>

        <label className="block space-y-1">
          <span className="block text-xs font-bold text-slate-700">Açıklama / Sebep</span>
          <textarea rows={3} required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Düzeltme gerekçesini yazınız (denetim kaydı için zorunlu)..." className="w-full text-xs border border-slate-300 rounded-lg p-2" />
        </label>

        <FormError message={error} />

        <div className="pt-2 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="bg-white border border-slate-200 text-slate-700 font-semibold text-xs px-3 py-2 rounded-lg">
            Vazgeç
          </button>
          <button type="submit" disabled={isSaving} className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50">
            Düzeltmeyi Kaydet
          </button>
        </div>
      </form>
    </Modal>
  );
}

function HistoryDrawer({ item, onClose, onChanged }: { item: StockControlItem; onClose: () => void; onChanged: () => void }) {
  const { data, error, isLoading, reload } = useApi<any[]>(
    `/api/v1/stock/movements?variantId=${item.variantId}&locationId=${item.locationId}&limit=50`
  );
  const [reversing, setReversing] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reverseError, setReverseError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const reverse = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setReverseError('');
    try {
      await api(`/api/v1/stock/movements/${reversing}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) });
      setReversing(null);
      setReason('');
      reload();
      onChanged();
    } catch (err: any) {
      setReverseError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // A movement that a sale, return or goods receipt booked is undone on that document, not here:
  // reversing only the stock would leave the document saying it still happened.
  const canReverse = (movement: any) =>
    !movement.isReversal &&
    !movement.reversedByMovement &&
    !movement.saleId &&
    !movement.salesReturnId &&
    !movement.purchaseOrderId &&
    !['MAL_KABUL', 'SATIS', 'SATIS_IADE', 'TEDARIKCI_IADE', 'SAYIM_DUZELTME'].includes(movement.type);

  return (
    <Drawer isOpen onClose={onClose} title={`Hareket Geçmişi — ${item.variantSku}`}>
      <div className="space-y-3 text-xs">
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="font-bold text-slate-900">{item.productName}</div>
          <div className="text-[11px] text-slate-500 font-mono mt-0.5">{item.barcode} · {item.locationCode}</div>
        </div>

        <FormError message={error} />
        {!error && !isLoading && data?.length === 0 && (
          <div className="p-6 text-center text-slate-500">Bu rafta henüz stok hareketi yok.</div>
        )}

        <div className="divide-y divide-slate-100">
          {data?.flatMap((movement) =>
            movement.items
              .filter((line: any) => line.variantId === item.variantId)
              .filter((line: any) => line.sourceLocationId === item.locationId || line.targetLocationId === item.locationId)
              .map((line: any) => (
                <div key={line.id} className="py-2.5">
                  <div className="flex justify-between gap-2 font-bold text-slate-900">
                    <span>
                      {line.targetLocationId === item.locationId ? '+' : '-'}
                      {line.quantity} Adet ({MOVEMENT_LABELS[movement.type] || movement.type})
                    </span>
                    <span className="text-slate-400 font-normal">{formatDate(movement.createdAt, true)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Belge: {movement.documentNo || movement.movementNumber} · {movement.createdBy?.name}
                  </div>
                  {movement.reversedByMovement && (
                    <div className="mt-1 text-[11px] font-bold text-amber-700">Geri alındı</div>
                  )}
                  {movement.isReversal && <div className="mt-1 text-[11px] font-bold text-slate-500">Geri alma hareketi</div>}
                  {canReverse(movement) && reversing !== movement.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setReversing(movement.id);
                        setReason('');
                        setReverseError('');
                      }}
                      className="mt-1.5 text-[11px] font-bold text-rose-700 border border-rose-200 rounded-lg px-2 py-1 hover:bg-rose-50"
                    >
                      Geri Al
                    </button>
                  )}
                  {reversing === movement.id && (
                    <form onSubmit={reverse} className="mt-2 space-y-2">
                      <input
                        autoFocus
                        required
                        minLength={5}
                        aria-label="Geri alma sebebi"
                        placeholder="Geri alma sebebi (en az 5 karakter)"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className="w-full text-xs border border-slate-300 rounded-lg p-2"
                      />
                      <FormError message={reverseError} />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setReversing(null)} className="text-[11px] font-semibold text-slate-600 px-2 py-1">
                          Vazgeç
                        </button>
                        <button type="submit" disabled={isSaving} className="text-[11px] font-bold text-white bg-rose-600 rounded-lg px-3 py-1.5 disabled:opacity-50">
                          Hareketi Geri Al
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))
          )}
        </div>
      </div>
    </Drawer>
  );
}

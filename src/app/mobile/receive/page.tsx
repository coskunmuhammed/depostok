'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { formatCurrency } from '@/lib/utils/currency-parser';

interface ReceiptLine {
  variantId: string;
  productName: string;
  variantSku: string;
  purchaseOrderItemId?: string;
  deliveredQuantity: number;
  acceptedQuantity: number;
  damagedAcceptedQuantity: number;
  rejectedQuantity: number;
  /** As the cost box holds it: '' until the order, the product's recorded cost or the user gives one. */
  unitCost: string;
  /** Why the cost box started empty, shown until the user fills it. */
  costNote?: string;
}

/** The first recorded cost above zero: a cost of 0 means none was recorded and must not reach the receipt. */
function recordedCost(...costs: Array<number | null | undefined>): string {
  const cost = costs.find((c) => typeof c === 'number' && c > 0);
  return cost === undefined ? '' : String(cost);
}

/**
 * The typed unit cost, or null while the box is empty or holds something that is not a cost.
 * The cost box is a text box because a number box reads a typed "152,50" as 15250 in a browser whose
 * language groups thousands with a comma. One separator with at most two decimals is a cost; a grouped
 * amount such as "1.234,50" is refused rather than read one way or the other.
 */
function parseUnitCost(value: string): number | null {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(`${match[1]}.${match[2] ?? '0'}`) : null;
}

export default function MobileReceivePage() {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedPOId, setSelectedPOId] = useState('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState('');

  const [scannedItems, setScannedItems] = useState<ReceiptLine[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const [supRes, poRes, whRes] = await Promise.all([
        fetch('/api/supplier').then((r) => r.json()),
        fetch('/api/v1/purchase-orders?status=APPROVED').then((r) => r.json()),
        fetch('/api/v1/warehouses').then((r) => r.json()),
      ]);

      if (supRes.success) setSuppliers(supRes.data || []);
      if (poRes.success) setOrders(poRes.data || []);
      if (whRes.success) setWarehouses(whRes.data || []);
    } catch (err: any) {
      setError('Veriler yüklenirken hata oluştu: ' + err.message);
    }
  };

  const handlePOChange = (poId: string) => {
    setSelectedPOId(poId);
    const po = orders.find((o) => o.id === poId);
    if (po) {
      if (po.supplierId) setSelectedSupplierId(po.supplierId);
      if (po.warehouseId) setSelectedWarehouseId(po.warehouseId);

      // Pre-fill scanned items from PO items
      const items: ReceiptLine[] = po.items.map((i: any) => ({
        variantId: i.variantId,
        productName: i.variant?.product?.name || 'Ürün',
        variantSku: i.variant?.variantSku || '',
        purchaseOrderItemId: i.id,
        deliveredQuantity: i.orderedQuantity - i.receivedQuantity,
        acceptedQuantity: i.orderedQuantity - i.receivedQuantity,
        damagedAcceptedQuantity: 0,
        rejectedQuantity: 0,
        unitCost: String(Number(i.unitCost)),
      }));
      setScannedItems(items);
    }
  };

  const handleScanBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;

    try {
      setError('');
      const res = await fetch(`/api/v1/mobile/lookup?barcode=${encodeURIComponent(code)}`);
      const data = await res.json();

      if (!data.success || !data.data) {
        setError(data.error || 'Barkod bulunamadı: ' + code);
        return;
      }

      const { product, variant, permissions } = data.data;
      const existing = scannedItems.find((i) => i.variantId === variant.id);

      if (existing) {
        setScannedItems((prev) =>
          prev.map((i) =>
            i.variantId === variant.id
              ? { ...i, acceptedQuantity: i.acceptedQuantity + 1, deliveredQuantity: i.deliveredQuantity + 1 }
              : i
          )
        );
      } else {
        // The lookup leaves both costs out for a user without COST_VIEW: they type the cost from the delivery note.
        const unitCost = recordedCost(variant.costPrice, product.purchasePrice);
        setScannedItems((prev) => [
          ...prev,
          {
            variantId: variant.id,
            productName: product.name,
            variantSku: variant.sku,
            deliveredQuantity: 1,
            acceptedQuantity: 1,
            damagedAcceptedQuantity: 0,
            rejectedQuantity: 0,
            unitCost,
            costNote: unitCost
              ? undefined
              : permissions?.canViewCost
                ? 'Ürünün kayıtlı alış fiyatı yok. İrsaliyedeki birim fiyatı yazın.'
                : 'Maliyeti görme yetkiniz yok. İrsaliyedeki birim fiyatı yazın.',
          },
        ]);
      }
      setBarcodeInput('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleFinalize = async () => {
    if (!selectedSupplierId || !selectedWarehouseId || !deliveryNoteNumber.trim() || scannedItems.length === 0) {
      setError('Lütfen tedarikçi, depo, irsaliye numarası ve en az 1 mal kabul kalemi giriniz.');
      return;
    }

    const withoutCost = scannedItems.filter((i) => parseUnitCost(i.unitCost) === null);
    if (withoutCost.length > 0) {
      setError(
        `Birim maliyeti eksik ya da hatalı kalem var: ${withoutCost.map((i) => i.productName).join(', ')}. İrsaliyedeki birim fiyatı yazın (ör. 152,50).`
      );
      return;
    }

    try {
      setLoading(true);
      setError('');

      // 1. Create GoodsReceipt Draft
      const createRes = await fetch('/api/v1/goods-receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: selectedSupplierId,
          purchaseOrderId: selectedPOId || undefined,
          warehouseId: selectedWarehouseId,
          deliveryNoteNumber,
          items: scannedItems.map((i) => ({
            variantId: i.variantId,
            purchaseOrderItemId: i.purchaseOrderItemId,
            deliveredQuantity: i.deliveredQuantity,
            acceptedQuantity: i.acceptedQuantity,
            damagedAcceptedQuantity: i.damagedAcceptedQuantity,
            rejectedQuantity: i.rejectedQuantity,
            unitCostSnapshot: parseUnitCost(i.unitCost),
          })),
        }),
      });

      const createData = await createRes.json();
      if (!createData.success) {
        throw new Error(createData.error || 'İrsaliye taslağı oluşturulamadı.');
      }

      const receiptId = createData.data.id;

      // 2. Complete GoodsReceipt
      const compRes = await fetch(`/api/v1/goods-receipts/${receiptId}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': `MOB-GRN-${receiptId}-${Date.now()}`,
        },
      });

      const compData = await compRes.json();
      if (!compData.success) {
        throw new Error(compData.error || 'Mal kabul kesinleştirilemedi.');
      }

      setSuccessMsg(`Mal kabul başarıyla kesinleştirildi! (Kabul No: ${compData.data.receiptNumber})`);
      setScannedItems([]);
      setDeliveryNoteNumber('');
      setSelectedPOId('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 font-sans max-w-lg mx-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-4 rounded-2xl mb-4 shadow-lg">
        <Link href="/mobile" className="text-slate-400 hover:text-white text-xs font-semibold">
          ← Ana Menü
        </Link>
        <h1 className="text-base font-bold bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent">
          Mobil Mal Kabul
        </h1>
        <span className="text-xs bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded-full">
          Canlı
        </span>
      </div>

      {error && (
        <div className="p-3 mb-4 bg-red-950/90 border border-red-800 text-red-300 rounded-xl text-xs">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-3 mb-4 bg-emerald-950/90 border border-emerald-800 text-emerald-300 rounded-xl text-xs font-semibold">
          {successMsg}
        </div>
      )}

      {/* Inputs Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 mb-4 shadow-xl text-xs">
        <div>
          <label htmlFor="receive-order" className="block text-slate-400 mb-1 font-medium">Satın Alma Siparişi (Opsiyonel)</label>
          <select
            id="receive-order"
            value={selectedPOId}
            onChange={(e) => handlePOChange(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-teal-500"
          >
            <option value="">-- Bağımsız İrsaliye Kabulü --</option>
            {orders.map((po) => (
              <option key={po.id} value={po.id}>
                {po.orderNumber} ({po.supplier?.company})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="receive-supplier" className="block text-slate-400 mb-1 font-medium">Tedarikçi Firma *</label>
          <select
            id="receive-supplier"
            value={selectedSupplierId}
            onChange={(e) => setSelectedSupplierId(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-teal-500"
          >
            <option value="">-- Tedarikçi Seçiniz --</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.company}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="receive-warehouse" className="block text-slate-400 mb-1 font-medium">Depo *</label>
          <select
            id="receive-warehouse"
            value={selectedWarehouseId}
            onChange={(e) => setSelectedWarehouseId(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-teal-500"
          >
            <option value="">-- Depo Seçiniz --</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="receive-delivery-note" className="block text-slate-400 mb-1 font-medium">İrsaliye Belge Numarası *</label>
          <input
            id="receive-delivery-note"
            type="text"
            placeholder="Örn: IRS-2026-99421"
            value={deliveryNoteNumber}
            onChange={(e) => setDeliveryNoteNumber(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-teal-500 font-mono"
          />
        </div>
      </div>

      {/* Barcode Scanner Input */}
      <form onSubmit={handleScanBarcode} className="mb-4">
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Barkod Okutun veya Yazın..."
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 text-xs font-mono focus:outline-none focus:border-emerald-500 shadow-inner"
          />
          <button
            type="submit"
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-4 py-2.5 rounded-xl font-semibold transition shadow-md"
          >
            Ekle
          </button>
        </div>
      </form>

      {/* Scanned Items List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4 shadow-xl text-xs space-y-3">
        <h2 className="font-bold text-slate-300 border-b border-slate-800 pb-2">
          Mal Kabul Kalemleri ({scannedItems.length})
        </h2>

        {scannedItems.length === 0 ? (
          <p className="text-slate-500 text-center py-4">Henüz ürün eklenmedi veya okutulmadı.</p>
        ) : (
          scannedItems.map((item, idx) => (
            <div
              key={idx}
              role="group"
              aria-label={`${item.productName} ${item.variantSku}`}
              className="bg-slate-800/60 border border-slate-700/50 p-3 rounded-xl space-y-2"
            >
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-semibold text-slate-100">{item.productName}</p>
                  <p className="text-slate-400 font-mono text-[10px]">{item.variantSku}</p>
                </div>
                <span className="text-emerald-400 font-mono font-bold">{item.acceptedQuantity} Adet</span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-700/40 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Kabul:</span>
                  <input
                    type="number"
                    value={item.acceptedQuantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      const updated = [...scannedItems];
                      updated[idx].acceptedQuantity = val;
                      updated[idx].deliveredQuantity = val + updated[idx].damagedAcceptedQuantity + updated[idx].rejectedQuantity;
                      setScannedItems(updated);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-center text-emerald-400 font-bold"
                  />
                </div>
                <div>
                  <span className="text-amber-400 block">Hasarlı:</span>
                  <input
                    type="number"
                    value={item.damagedAcceptedQuantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      const updated = [...scannedItems];
                      updated[idx].damagedAcceptedQuantity = val;
                      updated[idx].deliveredQuantity = updated[idx].acceptedQuantity + val + updated[idx].rejectedQuantity;
                      setScannedItems(updated);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-center text-amber-400 font-bold"
                  />
                </div>
                <div>
                  <span className="text-rose-400 block">Red:</span>
                  <input
                    type="number"
                    value={item.rejectedQuantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 0;
                      const updated = [...scannedItems];
                      updated[idx].rejectedQuantity = val;
                      updated[idx].deliveredQuantity = updated[idx].acceptedQuantity + updated[idx].damagedAcceptedQuantity + val;
                      setScannedItems(updated);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-center text-rose-400 font-bold"
                  />
                </div>
              </div>

              {item.purchaseOrderItemId ? (
                <div className="flex justify-between items-center pt-1 border-t border-slate-700/40 text-[11px]">
                  <span className="text-slate-400">Birim Maliyet (siparişten):</span>
                  <span className="font-mono text-slate-200">{formatCurrency(Number(item.unitCost))}</span>
                </div>
              ) : (
                <div className="pt-1 border-t border-slate-700/40 text-[11px] space-y-1">
                  <label htmlFor={`receive-cost-${idx}`} className="text-slate-400 block">
                    Birim Maliyet (₺) *
                  </label>
                  <input
                    id={`receive-cost-${idx}`}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="İrsaliyedeki birim fiyat (ör. 152,50)"
                    value={item.unitCost}
                    onChange={(e) => {
                      const unitCost = e.target.value;
                      setScannedItems((prev) => prev.map((line, i) => (i === idx ? { ...line, unitCost } : line)));
                    }}
                    className={`w-full bg-slate-900 border rounded px-1.5 py-1 text-slate-100 font-mono ${
                      parseUnitCost(item.unitCost) === null ? 'border-amber-500' : 'border-slate-700'
                    }`}
                  />
                  {item.costNote && !item.unitCost && <p className="text-amber-400">{item.costNote}</p>}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Action Button */}
      <button
        onClick={handleFinalize}
        disabled={loading || scannedItems.length === 0}
        className="w-full py-3 bg-gradient-to-r from-teal-600 via-emerald-600 to-green-600 hover:from-teal-500 hover:to-green-500 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-emerald-600/30 disabled:opacity-50"
      >
        {loading ? 'Kesinleştiriliyor...' : 'İrsaliye Mal Kabulünü Kesinleştir'}
      </button>
    </div>
  );
}

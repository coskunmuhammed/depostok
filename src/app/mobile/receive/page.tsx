'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function MobileReceivePage() {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedPOId, setSelectedPOId] = useState('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState('');

  const [scannedItems, setScannedItems] = useState<any[]>([]);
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
        fetch('/api/location').then((r) => r.json()), // or warehouses
      ]);

      if (supRes.success) setSuppliers(supRes.data || []);
      if (poRes.success) setOrders(poRes.data || []);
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
      const items = po.items.map((i: any) => ({
        variantId: i.variantId,
        productName: i.variant?.product?.name || 'Ürün',
        variantSku: i.variant?.variantSku || '',
        purchaseOrderItemId: i.id,
        orderedQuantity: i.orderedQuantity,
        receivedQuantity: i.receivedQuantity,
        remainingQuantity: i.orderedQuantity - i.receivedQuantity,
        deliveredQuantity: i.orderedQuantity - i.receivedQuantity,
        acceptedQuantity: i.orderedQuantity - i.receivedQuantity,
        damagedAcceptedQuantity: 0,
        rejectedQuantity: 0,
        unitCostSnapshot: Number(i.unitCost),
      }));
      setScannedItems(items);
    }
  };

  const handleScanBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    try {
      setError('');
      const res = await fetch(`/api/v1/mobile/lookup?query=${encodeURIComponent(barcodeInput)}`);
      const data = await res.json();

      if (!data.success || !data.data) {
        setError('Barkod bulunamadı: ' + barcodeInput);
        return;
      }

      const variant = data.data.variant;
      const existingIdx = scannedItems.findIndex((i) => i.variantId === variant.id);

      if (existingIdx >= 0) {
        const updated = [...scannedItems];
        updated[existingIdx].acceptedQuantity += 1;
        updated[existingIdx].deliveredQuantity += 1;
        setScannedItems(updated);
      } else {
        setScannedItems((prev) => [
          ...prev,
          {
            variantId: variant.id,
            productName: variant.product?.name || 'Ürün',
            variantSku: variant.variantSku,
            deliveredQuantity: 1,
            acceptedQuantity: 1,
            damagedAcceptedQuantity: 0,
            rejectedQuantity: 0,
            unitCostSnapshot: Number(variant.costPrice || variant.product?.purchasePrice || 0),
          },
        ]);
      }
      setBarcodeInput('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleFinalize = async () => {
    if (!selectedSupplierId || !deliveryNoteNumber.trim() || scannedItems.length === 0) {
      setError('Lütfen tedarikçi, irsaliye numarası ve en az 1 mal kabul kalemi giriniz.');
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
          warehouseId: selectedWarehouseId || undefined,
          deliveryNoteNumber,
          items: scannedItems,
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
          <label className="block text-slate-400 mb-1 font-medium">Satın Alma Siparişi (Opsiyonel)</label>
          <select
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
          <label className="block text-slate-400 mb-1 font-medium">Tedarikçi Firma *</label>
          <select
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
          <label className="block text-slate-400 mb-1 font-medium">İrsaliye Belge Numarası *</label>
          <input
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
            <div key={idx} className="bg-slate-800/60 border border-slate-700/50 p-3 rounded-xl space-y-2">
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

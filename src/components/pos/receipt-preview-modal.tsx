'use client';

import React, { useRef } from 'react';
import { CheckCircle2, Printer, X, ShieldCheck, Download, Copy } from 'lucide-react';

export interface ReceiptModalProps {
  isOpen: boolean;
  saleData: any;
  onClose: () => void;
  onPrint?: () => void;
}

export function ReceiptPreviewModal({ isOpen, saleData, onClose, onPrint }: ReceiptModalProps) {
  const receiptRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !saleData) return null;

  const items = saleData.items || [];
  const payments = saleData.payments || [];

  const subtotal = Number(saleData.subtotal || 0);
  const discount = Number(saleData.discount || saleData.campaignDiscount || 0) + Number(saleData.manualDiscount || 0);
  const finalAmount = Number(saleData.finalAmount || (subtotal - discount));
  const vatAmount = Number(saleData.vatAmount || (finalAmount - finalAmount / 1.2));
  const vatBase = finalAmount - vatAmount;

  const dateStr = saleData.createdAt
    ? new Date(saleData.createdAt).toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleString('tr-TR');

  const customerName = saleData.customer
    ? `${saleData.customer.firstName || ''} ${saleData.customer.lastName || ''}`.trim()
    : 'Perakende Müşteri';

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }

    // Fallback: Open formatted thermal receipt print window
    if (receiptRef.current) {
      const printWindow = window.open('', '_blank', 'width=400,height=600');
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>Satış Bilgi Fişi - ${saleData.saleNumber}</title>
            <style>
              @media print {
                @page { size: 80mm auto; margin: 0; }
                body { margin: 0; padding: 6px; }
              }
              body {
                font-family: 'Courier New', Courier, monospace;
                font-size: 12px;
                line-height: 1.3;
                width: 300px;
                margin: 0 auto;
                color: #000;
              }
              .text-center { text-align: center; }
              .text-right { text-align: right; }
              .bold { font-weight: bold; }
              .divider { border-top: 1px dashed #000; margin: 6px 0; }
              .double-divider { border-top: 2px dashed #000; margin: 6px 0; }
              .flex-row { display: flex; justify-content: space-between; }
              .item-table { width: 100%; border-collapse: collapse; }
              .item-table td { padding: 2px 0; vertical-align: top; }
            </style>
          </head>
          <body>
            ${receiptRef.current.innerHTML}
          </body>
          </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
        }, 250);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in duration-200">
        
        {/* MODAL HEADER BANNER */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 p-5 text-white flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-2xl backdrop-blur-md">
              <CheckCircle2 className="w-7 h-7 text-emerald-200" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg leading-tight tracking-wide">SATIŞ TAMAMLANDI</h3>
              <p className="text-xs text-emerald-100/80 font-mono mt-0.5">
                Satış No: <span className="font-bold text-white">{saleData.saleNumber}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white bg-black/10 hover:bg-black/20 rounded-xl transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODAL BODY: RECEIPT PAPER VIEW */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-950 flex justify-center">
          
          {/* 80mm THERMAL RECEIPT CONTAINER */}
          <div
            ref={receiptRef}
            className="w-full max-w-[340px] bg-[#fffef9] text-slate-900 font-mono text-[11px] p-5 rounded-xl shadow-2xl border border-amber-200/60 relative select-text"
            style={{
              backgroundImage: 'radial-gradient(#e5e7eb 0.75px, transparent 0.75px)',
              backgroundSize: '12px 12px',
            }}
          >
            {/* Top ZigZag Decorative Edge */}
            <div className="text-center font-bold text-slate-800 text-sm tracking-wider uppercase mb-1">
              DİDİM KIYI EXPORT
            </div>
            <div className="text-center text-[10px] text-slate-600 font-sans uppercase font-bold tracking-tight">
              Merkez Mağaza • Perakende Kasa Terminali
            </div>
            <div className="text-center text-[9px] text-slate-500 font-sans">
              Atatürk Bulvarı No:42 Didim / Aydın • Tel: 0256 811 00 00
            </div>

            <div className="my-2 border-b border-dashed border-slate-400" />

            {/* Document Header Badge */}
            <div className="text-center py-1 bg-slate-100 rounded border border-slate-300 font-sans font-black text-xs text-slate-800 tracking-wider">
              SATIŞ BİLGİ FİŞİ
            </div>
            <div className="text-[9px] text-center font-sans text-slate-500 mt-0.5">
              (Kurum İçi Operasyonel Stok & Satış Belgesi)
            </div>

            <div className="my-2 border-b border-dashed border-slate-400" />

            {/* Sale Meta */}
            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Tarih / Saat:</span>
                <span className="font-bold">{dateStr}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fiş / Satış No:</span>
                <span className="font-bold font-mono text-slate-900">{saleData.saleNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Kasa / Kasiyer:</span>
                <span>{saleData.registerCode || 'KASA-TEST-01'} / {saleData.cashierName || 'Test Kasiyer'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Müşteri:</span>
                <span className="font-bold">{customerName}</span>
              </div>
            </div>

            <div className="my-2 border-b border-dashed border-slate-400" />

            {/* Items Table */}
            <div className="space-y-2">
              <div className="flex justify-between text-[9px] font-sans font-bold text-slate-500 border-b border-slate-300 pb-1 uppercase">
                <span>Ürün & Varyant</span>
                <span>Tutar</span>
              </div>

              {items.length === 0 ? (
                <div className="text-center py-2 text-slate-400 italic">Kalem bilgisi mevcut değil</div>
              ) : (
                items.map((item: any, idx: number) => {
                  const pName = item.productNameSnapshot || item.productName || 'Ürün';
                  const size = item.sizeSnapshot || item.size;
                  const color = item.colorSnapshot || item.color;
                  const qty = Number(item.quantity || 1);
                  const uPrice = Number(item.unitPrice || 0);
                  const lTotal = Number(item.lineTotal || (qty * uPrice));
                  const origPrice = Number(item.originalUnitPrice || uPrice);
                  const hasDisc = Number(item.discountAmount || item.campaignDiscountAmount || 0) > 0 || origPrice > uPrice;

                  return (
                    <div key={idx} className="space-y-0.5">
                      <div className="font-bold text-slate-900 flex justify-between leading-tight">
                        <span>{pName} {size ? `(${size})` : ''} {color ? `[${color}]` : ''}</span>
                      </div>

                      <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                        <span>
                          {qty} Adet x {uPrice.toFixed(2)} ₺
                          {hasDisc && <span className="text-[9px] text-rose-600 italic ml-1">(İndirimli)</span>}
                        </span>
                        <span className="font-bold text-slate-900">{lTotal.toFixed(2)} ₺</span>
                      </div>

                      {hasDisc && (
                        <div className="text-[9px] text-slate-400 line-through pl-2">
                          Normal Fiyat: {(qty * origPrice).toFixed(2)} ₺
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="my-2 border-b border-dashed border-slate-400" />

            {/* Totals Summary */}
            <div className="space-y-1 text-[10px]">
              <div className="flex justify-between text-slate-600">
                <span>Ara Toplam:</span>
                <span>{subtotal.toFixed(2)} ₺</span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between font-bold text-rose-600">
                  <span>Toplam İndirim / İskonto:</span>
                  <span>-{discount.toFixed(2)} ₺</span>
                </div>
              )}

              <div className="flex justify-between text-slate-500 text-[9px]">
                <span>KDV Matrahı (%20):</span>
                <span>{vatBase.toFixed(2)} ₺</span>
              </div>

              <div className="flex justify-between text-slate-500 text-[9px]">
                <span>Hesaplanan KDV (%20):</span>
                <span>{vatAmount.toFixed(2)} ₺</span>
              </div>

              <div className="my-1.5 border-b-2 border-slate-800" />

              <div className="flex justify-between items-baseline text-sm font-black text-slate-900">
                <span>GENEL TOPLAM:</span>
                <span className="text-base">{finalAmount.toFixed(2)} ₺</span>
              </div>

              <div className="my-1.5 border-b-2 border-slate-800" />
            </div>

            {/* Payments Section */}
            <div className="space-y-1 text-[10px]">
              <div className="font-sans font-bold text-[9px] uppercase text-slate-500">Ödeme Detayı:</div>
              {payments.length === 0 ? (
                <div className="flex justify-between">
                  <span>Tahsilat Türü:</span>
                  <span className="font-bold">Nakit</span>
                </div>
              ) : (
                payments.map((p: any, idx: number) => {
                  let pLabel = 'Nakit';
                  if (p.paymentType === 'CREDIT_CARD') pLabel = 'Kredi Kartı';
                  else if (p.paymentType === 'DEBIT_CARD') pLabel = 'Banka Kartı';
                  else if (p.paymentType === 'BANK_TRANSFER') pLabel = 'Havale / EFT';
                  else if (p.paymentType === 'OTHER') pLabel = 'Diğer';

                  return (
                    <div key={idx} className="flex justify-between text-slate-800 font-medium">
                      <span>{pLabel}:</span>
                      <span className="font-bold">{Number(p.amount || 0).toFixed(2)} ₺</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="my-3 border-b border-dashed border-slate-400" />

            {/* BARCODE & QR REPRESENTATION */}
            <div className="text-center space-y-2 py-1">
              {/* Pseudo SVG Barcode */}
              <div className="flex justify-center items-center gap-[2px] h-9 bg-white p-1 rounded border border-slate-200">
                {Array.from({ length: 38 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-full bg-slate-900"
                    style={{
                      width: `${(i % 3 === 0 ? 3 : i % 2 === 0 ? 1 : 2)}px`,
                      opacity: i % 7 === 0 ? 0.2 : 1,
                    }}
                  />
                ))}
              </div>
              <div className="font-mono text-[9px] font-bold tracking-widest text-slate-700">
                *{saleData.saleNumber}*
              </div>

              <div className="text-[8px] font-sans text-slate-500 leading-tight border-t border-slate-200 pt-2 uppercase">
                <div className="font-bold text-slate-700">Teşekkür Ederiz!</div>
                <div>Bu belge kurum içi operasyonel kasa satış bilgi belgesidir.</div>
                <div>Mali Z Raporu veya e-Fatura belgesi değildir.</div>
              </div>
            </div>

          </div>
        </div>

        {/* MODAL FOOTER ACTION BUTTONS */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Stok düşümü ve ledger kaydı tamamlandı.</span>
          </div>

          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={handlePrint}
              className="flex-1 sm:flex-initial px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-sky-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Satış Bilgi Fişi Yazdır (80mm)
            </button>

            <button
              onClick={onClose}
              className="flex-1 sm:flex-initial px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer"
            >
              Kapat & Yeni Satış
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

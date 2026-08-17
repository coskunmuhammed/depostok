'use client';

import React, { useRef } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Printer,
  X,
  Banknote,
  Calculator,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  User,
  Store,
  FileText,
} from 'lucide-react';

export interface SessionClosureModalProps {
  isOpen: boolean;
  closureData: {
    session: any;
    summary: {
      openingCash: number;
      totalCashSales: number;
      manualCashIn: number;
      manualCashOut: number;
      cashReturns: number;
      expectedCash: number;
      closingCash: number;
      difference: number;
    };
  } | null;
  onClose: () => void;
}

export function SessionClosureModal({ isOpen, closureData, onClose }: SessionClosureModalProps) {
  const receiptRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !closureData) return null;

  const { session, summary } = closureData;
  const diff = Number(summary.difference || 0);

  const isExact = Math.abs(diff) < 0.01;
  const isSurplus = diff > 0.01;
  const isDeficit = diff < -0.01;

  const openingCash = Number(summary.openingCash || 0);
  const totalCashSales = Number(summary.totalCashSales || 0);
  const manualCashIn = Number(summary.manualCashIn || 0);
  const manualCashOut = Number(summary.manualCashOut || 0);
  const cashReturns = Number(summary.cashReturns || 0);
  const expectedCash = Number(summary.expectedCash || 0);
  const closingCash = Number(summary.closingCash || 0);

  const registerName = session?.register?.name || 'KASA-TEST-01';
  const registerCode = session?.register?.code || 'KASA-01';
  const cashierName = session?.user?.name || 'Test Kasiyer';

  const openedAtStr = session?.createdAt
    ? new Date(session.createdAt).toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleString('tr-TR');

  const closedAtStr = session?.closedAt
    ? new Date(session.closedAt).toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleString('tr-TR');

  const handlePrintZReport = () => {
    if (receiptRef.current) {
      const printWindow = window.open('', '_blank', 'width=400,height=650');
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>Kasa Gün Sonu Z-Raporu - ${registerCode}</title>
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
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in duration-200">
        
        {/* MODAL HEADER BANNER */}
        <div
          className={`p-6 text-white flex items-center justify-between shadow-lg ${
            isExact
              ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600'
              : isSurplus
              ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600'
              : 'bg-gradient-to-r from-rose-700 via-rose-600 to-red-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/20 rounded-2xl backdrop-blur-md">
              {isExact ? (
                <CheckCircle2 className="w-8 h-8 text-emerald-200 animate-pulse" />
              ) : isSurplus ? (
                <ShieldAlert className="w-8 h-8 text-amber-200 animate-pulse" />
              ) : (
                <AlertTriangle className="w-8 h-8 text-rose-200 animate-pulse" />
              )}
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-white/80">
                KASA OTURUMU KAPATILDI
              </div>
              <h3 className="font-extrabold text-xl leading-tight tracking-wide mt-0.5">
                Gün Sonu Kasa Mutabakat Raporu
              </h3>
              <p className="text-xs text-white/80 font-mono mt-0.5">
                Kasa: <span className="font-bold text-white">{registerName} ({registerCode})</span>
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

        {/* MODAL BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-950">
          
          {/* RECONCILIATION STATUS CALLOUT BANNER */}
          <div
            className={`p-4 rounded-2xl border flex flex-col md:flex-row items-center justify-between gap-4 shadow-lg ${
              isExact
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : isSurplus
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`p-2 rounded-xl font-bold text-xs ${
                  isExact ? 'bg-emerald-500/20 text-emerald-400' : isSurplus ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400'
                }`}
              >
                {isExact ? 'DENK KASA' : isSurplus ? 'KASA FAZLASI' : 'KASA AÇIĞI'}
              </div>

              <div>
                <h4 className="text-sm font-bold text-white">
                  {isExact
                    ? 'Kasa Tam Mutabakat ile Kapatıldı'
                    : isSurplus
                    ? `Kasa Sayımında +${diff.toFixed(2)} ₺ Fazlalık Bulundu`
                    : `Kasa Sayımında ${diff.toFixed(2)} ₺ Eksik Bulundu`}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isExact
                    ? 'Sayılân nakit tutarı ile sistemdeki beklenen nakit tam olarak birebir eşleşmektedir.'
                    : 'Fark kaydı otomatik olarak denetim izine ve yönetici bildirimlerine işlenmiştir.'}
                </p>
              </div>
            </div>

            <div className="text-right whitespace-nowrap">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Mutabakat Farkı</div>
              <div
                className={`text-xl font-black ${
                  isExact ? 'text-emerald-400' : isSurplus ? 'text-amber-400' : 'text-rose-400'
                }`}
              >
                {diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2)} ₺
              </div>
            </div>
          </div>

          {/* FINANCIAL SUMMARY GRID (4 CARDS) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            
            {/* 1. Açılış Nakit */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-md">
              <div className="flex justify-between items-center text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Açılış Nakit</span>
                <Banknote className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-base font-extrabold text-white">{openingCash.toFixed(2)} ₺</div>
              <div className="text-[9px] text-slate-500">Devreden Kasa Parası</div>
            </div>

            {/* 2. Nakit Satışlar */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-md">
              <div className="flex justify-between items-center text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Nakit Satışlar</span>
                <ArrowUpRight className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-base font-extrabold text-emerald-400">+{totalCashSales.toFixed(2)} ₺</div>
              <div className="text-[9px] text-slate-500">Tahsil Edilen Nakit</div>
            </div>

            {/* 3. Beklenen Nakit */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-md">
              <div className="flex justify-between items-center text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Beklenen Nakit</span>
                <Calculator className="w-4 h-4 text-indigo-400" />
              </div>
              <div className="text-base font-extrabold text-indigo-300">{expectedCash.toFixed(2)} ₺</div>
              <div className="text-[9px] text-slate-500">Sistem Hesabı</div>
            </div>

            {/* 4. Sayılan Nakit */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-md">
              <div className="flex justify-between items-center text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Sayılan Nakit</span>
                <CheckCircle2 className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-base font-extrabold text-amber-300">{closingCash.toFixed(2)} ₺</div>
              <div className="text-[9px] text-slate-500">Fiziki Sayım Tutarı</div>
            </div>
          </div>

          {/* CASH MOVEMENTS BREAKDOWN (IF ANY) */}
          {(manualCashIn > 0 || manualCashOut > 0 || cashReturns > 0) && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-2">
              <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-400" /> Ara Nakit Hareketleri Detayı
              </h5>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {manualCashIn > 0 && (
                  <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex justify-between">
                    <span className="text-slate-400">Ara Kasa Girişi:</span>
                    <span className="font-bold text-emerald-400">+{manualCashIn.toFixed(2)} ₺</span>
                  </div>
                )}
                {manualCashOut > 0 && (
                  <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex justify-between">
                    <span className="text-slate-400">Kasa Çıkışı / Gider:</span>
                    <span className="font-bold text-rose-400">-{manualCashOut.toFixed(2)} ₺</span>
                  </div>
                )}
                {cashReturns > 0 && (
                  <div className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex justify-between">
                    <span className="text-slate-400">Nakit Satış İadeleri:</span>
                    <span className="font-bold text-amber-400">-{cashReturns.toFixed(2)} ₺</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SESSION AUDIT METADATA */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="flex items-center gap-3">
              <Store className="w-5 h-5 text-indigo-400" />
              <div>
                <div className="text-[10px] text-slate-500 font-bold uppercase">Kasa Terminali</div>
                <div className="font-bold text-white">{registerName} <span className="text-slate-400">({registerCode})</span></div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <User className="w-5 h-5 text-sky-400" />
              <div>
                <div className="text-[10px] text-slate-500 font-bold uppercase">Sorumlu Kasiyer</div>
                <div className="font-bold text-white">{cashierName}</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-emerald-400" />
              <div>
                <div className="text-[10px] text-slate-500 font-bold uppercase">Açılış Zamanı</div>
                <div className="font-bold text-slate-300">{openedAtStr}</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-rose-400" />
              <div>
                <div className="text-[10px] text-slate-500 font-bold uppercase">Kapanış Zamanı</div>
                <div className="font-bold text-slate-300">{closedAtStr}</div>
              </div>
            </div>
          </div>

          {/* HIDDEN THERMAL 80MM Z-REPORT RECEIPT CONTAINER FOR PRINTING */}
          <div className="hidden">
            <div ref={receiptRef} className="w-[300px] font-mono text-[11px] p-2 bg-white text-black">
              <div className="text-center bold text-sm">DİDİM KIYI EXPORT</div>
              <div className="text-center font-sans font-bold text-xs">KASA GÜN SONU Z-RAPORU</div>
              <div className="text-center text-[10px]">{registerName} ({registerCode})</div>
              <div className="divider" style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
              <div className="flex-row"><span>Kasiyer:</span><span>{cashierName}</span></div>
              <div className="flex-row"><span>Açılış:</span><span>{openedAtStr}</span></div>
              <div className="flex-row"><span>Kapanış:</span><span>{closedAtStr}</span></div>
              <div className="divider" style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
              <div className="flex-row"><span>Açılış Nakit:</span><span>{openingCash.toFixed(2)} ₺</span></div>
              <div className="flex-row"><span>Nakit Satışlar:</span><span>{totalCashSales.toFixed(2)} ₺</span></div>
              {manualCashIn > 0 && <div className="flex-row"><span>Kasa Giriş:</span><span>+{manualCashIn.toFixed(2)} ₺</span></div>}
              {manualCashOut > 0 && <div className="flex-row"><span>Kasa Çıkış:</span><span>-{manualCashOut.toFixed(2)} ₺</span></div>}
              {cashReturns > 0 && <div className="flex-row"><span>Nakit İadeler:</span><span>-{cashReturns.toFixed(2)} ₺</span></div>}
              <div className="divider" style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
              <div className="flex-row bold"><span>BEKLENEN NAKİT:</span><span>{expectedCash.toFixed(2)} ₺</span></div>
              <div className="flex-row bold"><span>SAYILAN NAKİT:</span><span>{closingCash.toFixed(2)} ₺</span></div>
              <div className="divider" style={{ borderTop: '2px dashed #000', margin: '4px 0' }} />
              <div className="flex-row bold" style={{ fontSize: '13px' }}>
                <span>FARK:</span>
                <span>{diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2)} ₺</span>
              </div>
              <div className="divider" style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
              <div className="text-center font-sans text-[9px] uppercase" style={{ marginTop: '8px' }}>
                Kasa Gün Sonu Mutabakat Çıktısıdır.<br />Arşiv Belgesidir.
              </div>
            </div>
          </div>

        </div>

        {/* MODAL FOOTER ACTIONS */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            onClick={handlePrintZReport}
            className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border border-slate-700 transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-sky-400" /> Gün Sonu Z-Raporu Yazdır (80mm)
          </button>

          <button
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
          >
            Mutabakatı Onayla ve Kapat
          </button>
        </div>

      </div>
    </div>
  );
}

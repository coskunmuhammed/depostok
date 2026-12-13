'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Barcode,
  Play,
  Copy,
  Zap,
  Printer,
  Wifi,
  WifiOff,
  Cpu,
  RefreshCw,
  Sliders,
  DollarSign,
  Layers,
  ArrowRight,
  Terminal,
  Activity,
  Award,
} from 'lucide-react';
import { POS_CHECK_STATUS_LABELS, labelFor } from '@/lib/status-labels';

export default function PosTestLabPage() {
  // Test Mode
  const [testMode, setTestMode] = useState<'SAFE_SIMULATION' | 'TRANSACTION_TEST'>('SAFE_SIMULATION');
  const [activeTab, setActiveTab] = useState<'READINESS' | 'DATA' | 'BARCODE' | 'SCENARIOS' | 'CONCURRENCY' | 'RECEIPT' | 'SCANNER' | 'SHORTCUTS'>('READINESS');

  // Readiness State
  const [readiness, setReadiness] = useState<any>(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);

  // Test Data State
  const [testDataset, setTestDataset] = useState<any[]>([]);
  const [isSeeding, setIsSeeding] = useState(false);
  const [quickSaleCart, setQuickSaleCart] = useState<any>(null);

  // Barcode Tester State
  const [barcodeInput, setBarcodeInput] = useState('TEST-100000002');
  const [barcodeDiagnosis, setBarcodeDiagnosis] = useState<any>(null);
  const [isDiagnosing, setIsDiagnosing] = useState(false);

  // Dual-Register Concurrency State
  const [concurrencyVariantId, setConcurrencyVariantId] = useState('');
  const [concurrencyResult, setConcurrencyResult] = useState<any>(null);
  const [isTestingConcurrency, setIsTestingConcurrency] = useState(false);

  // Receipt Tester State
  const [receiptWidth, setReceiptWidth] = useState<'80mm' | '58mm'>('80mm');
  const [receiptPreview, setReceiptPreview] = useState<any>(null);

  // Scanner Tester State
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerLogs, setScannerLogs] = useState<any[]>([]);
  const [currentBuffer, setCurrentBuffer] = useState('');
  const [lastScanTime, setLastScanTime] = useState<number>(0);

  // Shortcut Tester State
  const [detectedShortcut, setDetectedShortcut] = useState<string | null>(null);

  // Network Fault Simulation State
  const [networkMode, setNetworkMode] = useState<'ONLINE' | 'SLOW_3G' | 'OFFLINE' | 'TIMEOUT' | 'API_500'>('ONLINE');

  useEffect(() => {
    fetchReadiness();
    fetchReceiptPreview('80mm');
    fetchTestDataset();
  }, []);

  const fetchTestDataset = async () => {
    try {
      const res = await fetch('/api/v1/pos-test-lab/seed');
      const data = await res.json();
      if (data.success) {
        setTestDataset(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSeedData = async () => {
    setIsSeeding(true);
    try {
      const res = await fetch('/api/v1/pos-test-lab/seed', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert('POS Test Veri Seti Başarıyla Oluşturuldu!');
        fetchTestDataset();
        fetchReadiness();
      } else {
        alert(data.error || 'Seed hatası');
      }
    } catch (e) {
      alert('İşlem hatası');
    } finally {
      setIsSeeding(false);
    }
  };

  // Listen to keyboard shortcuts when on SHORTCUTS tab
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeTab === 'SHORTCUTS') {
        const keys = ['F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10', 'F12', 'Escape'];
        if (keys.includes(e.key)) {
          e.preventDefault();
          setDetectedShortcut(`${e.key} ALGILANDI → POS İşlevi Tetiklendi (${new Date().toLocaleTimeString()})`);
        }
      }

      // Scanner Capture Mode
      if (scannerActive) {
        const now = Date.now();
        if (e.key === 'Enter') {
          if (currentBuffer.length > 0) {
            const duration = lastScanTime ? now - lastScanTime : 0;
            const logItem = {
              code: currentBuffer,
              timestamp: new Date().toLocaleTimeString(),
              length: currentBuffer.length,
              durationMs: duration,
            };
            setScannerLogs((prev) => [logItem, ...prev.slice(0, 19)]);
            setCurrentBuffer('');
          }
        } else if (e.key.length === 1) {
          if (currentBuffer.length === 0) setLastScanTime(now);
          setCurrentBuffer((prev) => prev + e.key);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, scannerActive, currentBuffer, lastScanTime]);

  const fetchReadiness = async () => {
    setLoadingReadiness(true);
    try {
      const res = await fetch('/api/v1/pos-test-lab/readiness');
      const data = await res.json();
      if (data.success) {
        setReadiness(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingReadiness(false);
    }
  };

  const handleDiagnoseBarcode = async (codeToTest?: string) => {
    const targetCode = codeToTest || barcodeInput;
    if (!targetCode) return;
    setIsDiagnosing(true);
    try {
      const res = await fetch('/api/v1/pos-test-lab/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: targetCode }),
      });
      const data = await res.json();
      if (data.success) {
        setBarcodeDiagnosis(data.data);
      }
    } catch (e) {
      alert('Teşhis hatası');
    } finally {
      setIsDiagnosing(false);
    }
  };

  const handleRunConcurrencyTest = async () => {
    if (!concurrencyVariantId) {
      alert('Lütfen eşzamanlı test için bir Varyant ID giriniz veya hızlı test barkodlarından birini teşhis ediniz.');
      return;
    }
    setIsTestingConcurrency(true);
    try {
      const res = await fetch('/api/v1/pos-test-lab/concurrency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId: concurrencyVariantId }),
      });
      const data = await res.json();
      if (data.success) {
        setConcurrencyResult(data.data);
      }
    } catch (e) {
      alert('Concurrency test hatası');
    } finally {
      setIsTestingConcurrency(false);
    }
  };

  const fetchReceiptPreview = async (width: '80mm' | '58mm') => {
    try {
      const res = await fetch('/api/v1/pos-test-lab/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ width }),
      });
      const data = await res.json();
      if (data.success) {
        setReceiptPreview(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-6">
      {/* BANNER: TEST MODU */}
      <div className="bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-indigo-500/20 border border-amber-500/40 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-8 h-8 text-amber-400 animate-pulse" />
          <div>
            <h2 className="text-sm font-black text-amber-300 uppercase tracking-widest">
              TEST MODU — GERÇEK SATIŞ VE STOK ETKİLENMEZ
            </h2>
            <p className="text-xs text-slate-300">
              Kasa terminali geliştirmelerini ve pilot öncesi tüm senaryoları simüle eden korumalı test laboratuvarı.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-400">Çalışma Modu:</span>
          <button
            onClick={() => setTestMode('SAFE_SIMULATION')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              testMode === 'SAFE_SIMULATION'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            GÜVENLİ SİMÜLASYON
          </button>
          <button
            onClick={() => setTestMode('TRANSACTION_TEST')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              testMode === 'TRANSACTION_TEST'
                ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            İŞLEM TESTİ (YALNIZCA GELİŞTİRME)
          </button>
        </div>
      </div>

      {/* HEADER TABS */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('READINESS')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'READINESS' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Activity className="w-4 h-4 text-indigo-400" />
          Pilot Kontrol Listesi ({labelFor(POS_CHECK_STATUS_LABELS, readiness?.overallStatus) || 'Kontrol Ediliyor'})
        </button>

        <button
          onClick={() => setActiveTab('DATA')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'DATA' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4 text-emerald-400" />
          Test Verileri ({testDataset.length} Ürün)
        </button>

        <button
          onClick={() => setActiveTab('BARCODE')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'BARCODE' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Barcode className="w-4 h-4 text-sky-400" />
          Barkod Test Paneli
        </button>

        <button
          onClick={() => setActiveTab('CONCURRENCY')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'CONCURRENCY' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Zap className="w-4 h-4 text-amber-400" />
          Eşzamanlı Kasa (Concurrency)
        </button>

        <button
          onClick={() => setActiveTab('RECEIPT')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'RECEIPT' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Printer className="w-4 h-4 text-emerald-400" />
          Fiş Önizleme Tester
        </button>

        <button
          onClick={() => setActiveTab('SCANNER')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'SCANNER' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Cpu className="w-4 h-4 text-purple-400" />
          Fiziksel Okuyucu (Scanner)
        </button>

        <button
          onClick={() => setActiveTab('SHORTCUTS')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'SHORTCUTS' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Terminal className="w-4 h-4 text-rose-400" />
          Klavye Kısayol Tester
        </button>
      </div>

      {/* TAB 1: PILOT READINESS CHECKLIST */}
      {activeTab === 'READINESS' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Mağaza Pilotu Genel Durum</span>
              <h3 className={`text-2xl font-black ${readiness?.overallStatus === 'STORE PILOT READY' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {labelFor(POS_CHECK_STATUS_LABELS, readiness?.overallStatus) || 'Yükleniyor...'}
              </h3>
            </div>
            <button
              onClick={fetchReadiness}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Yeniden Kontrol Et
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {readiness?.checks?.map((check: any) => (
              <div key={check.key} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white mb-1">{check.label}</h4>
                  <p className="text-xs text-slate-400">{check.details}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                    check.status === 'READY'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : check.status === 'WARNING'
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {labelFor(POS_CHECK_STATUS_LABELS, check.status)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: TEST DATASET */}
      {activeTab === 'DATA' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">POS Test Veri Seti (Dataset)</span>
              <h3 className="text-xl font-bold text-white mt-1">
                Kasa Test Satışları İçin Hazırlanmış Örnek Ürün Kataloğu
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Aşağıdaki ürünleri fiziki veya sanal barkod okutarak kasa terminalinde gerçek test satışı yapabilirsiniz.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleSeedData}
                disabled={isSeeding}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {isSeeding ? 'Oluşturuluyor...' : 'Test Verilerini Sıfırla ve Yeniden Oluştur (Reseed)'}
              </button>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/80 text-slate-400 font-bold uppercase tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-4">Barkod</th>
                    <th className="p-4">Ürün Adı</th>
                    <th className="p-4">Varyant (Renk/Beden)</th>
                    <th className="p-4">Fiyat</th>
                    <th className="p-4 text-center">Satılabilir Stok</th>
                    <th className="p-4 text-center">Karantina Stok</th>
                    <th className="p-4">Test Amacı</th>
                    <th className="p-4 text-center">Eylem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {testDataset.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500 font-medium">
                        Test verileri henüz oluşturulmadı. Lütfen yukarıdaki "Test Verilerini Oluştur (Reseed)" butonuna basınız.
                      </td>
                    </tr>
                  ) : (
                    testDataset.map((item) => (
                      <tr key={item.variantId} className="hover:bg-slate-800/40 transition-colors">
                        <td className="p-4 font-mono font-bold text-amber-400">{item.barcode}</td>
                        <td className="p-4 font-bold text-white">{item.productName}</td>
                        <td className="p-4 text-slate-300">{item.color} / <span className="font-bold text-amber-400">{item.size}</span></td>
                        <td className="p-4 font-bold text-slate-200">{item.price.toFixed(2)} ₺</td>
                        <td className="p-4 text-center font-bold text-emerald-400">{item.sellableStock} Adet</td>
                        <td className="p-4 text-center font-bold text-rose-400">{item.quarantineStock} Adet</td>
                        <td className="p-4 text-xs text-indigo-300 font-semibold">{item.testPurpose}</td>
                        <td className="p-4 text-center">
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(item.barcode);
                              alert(`Barkod Kopyalandı: ${item.barcode}`);
                            }}
                            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold rounded-lg"
                          >
                            Kopyala
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BARCODE TEST PANEL */}
      {activeTab === 'BARCODE' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* BARCODE INPUT & PRESETS */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Barcode className="w-5 h-5 text-sky-400" /> Barkod Teşhis Paneli
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Barkod veya Varyant SKU</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
                />
                <button
                  onClick={() => handleDiagnoseBarcode()}
                  disabled={isDiagnosing}
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl"
                >
                  Teşhis Et
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Hızlı Test Barkodları</span>
              <div className="space-y-2">
                {fetchPresetBarcodes().map((preset) => (
                  <button
                    key={preset.barcode}
                    onClick={() => {
                      setBarcodeInput(preset.barcode);
                      handleDiagnoseBarcode(preset.barcode);
                    }}
                    className="w-full text-left bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 rounded-xl p-2.5 transition-all"
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-white">{preset.label}</span>
                      <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">{preset.barcode}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">{preset.description}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* DIAGNOSIS OUTPUT REPORT */}
          <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-white">Teşhis Sonuç Raporu</h3>

            {barcodeDiagnosis ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div>
                    <h4 className="text-base font-bold text-white">{barcodeDiagnosis.productName || 'Tanımsız'}</h4>
                    <span className="text-xs text-slate-400 font-mono">Varyant: {barcodeDiagnosis.variantSku || '-'}</span>
                  </div>
                  <span
                    className={`px-3 py-1.5 rounded-full text-xs font-black ${
                      barcodeDiagnosis.status === 'PASS'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : barcodeDiagnosis.status === 'WARNING'
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {labelFor(POS_CHECK_STATUS_LABELS, barcodeDiagnosis.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                    <span className="text-slate-500 block">Kullanılabilir Stok</span>
                    <span className="font-bold text-emerald-400 text-sm">{barcodeDiagnosis.availableStock ?? 0} Adet</span>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                    <span className="text-slate-500 block">Çözülen Satış Fiyatı</span>
                    <span className="font-bold text-amber-400 text-sm">{barcodeDiagnosis.resolvedPrice ?? 0} ₺</span>
                  </div>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                  <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Kontrol Adımları Logu</span>
                  <div className="space-y-1">
                    {barcodeDiagnosis.messages?.map((msg: string, idx: number) => (
                      <p key={idx} className="text-xs text-slate-300 flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        {msg}
                      </p>
                    ))}
                  </div>
                </div>

                {barcodeDiagnosis.variantId && (
                  <button
                    onClick={() => {
                      setConcurrencyVariantId(barcodeDiagnosis.variantId);
                      setActiveTab('CONCURRENCY');
                    }}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl"
                  >
                    Bu Ürünle Eşzamanlı Kasa (Concurrency) Testi Başlat
                  </button>
                )}
              </div>
            ) : (
              <p className="text-slate-500 text-xs italic">Lütfen teşhis etmek istediğiniz barkodu seçiniz.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CONCURRENCY SIMULATOR */}
      {activeTab === 'CONCURRENCY' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6 max-w-3xl">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-400" /> Eşzamanlı İki Kasa Son Ürün Çakışma Testi
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Stok miktarı 1 olan bir ürün için KASA A ve KASA B aynı anda paralel satış tamamla (complete) isteği gönderir.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Hedef Varyant ID</label>
              <input
                type="text"
                placeholder="Varyant UUID..."
                value={concurrencyVariantId}
                onChange={(e) => setConcurrencyVariantId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
              />
            </div>

            <button
              onClick={handleRunConcurrencyTest}
              disabled={isTestingConcurrency}
              className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm rounded-xl transition-all cursor-pointer shadow-lg shadow-amber-600/30"
            >
              {isTestingConcurrency ? 'Paralel İstekler Gönderiliyor...' : 'AYNI ANDA SATIŞI TAMAMLA (RUN CONCURRENCY TEST)'}
            </button>
          </div>

          {concurrencyResult && (
            <div className="bg-slate-950 border border-amber-500/30 rounded-2xl p-5 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">{concurrencyResult.testName}</span>
                <span className="text-xs text-slate-400 font-mono">Süre: {concurrencyResult.durationMs} ms</span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {concurrencyResult.results?.map((res: any) => (
                  <div key={res.register} className="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-1">
                    <span className="text-xs font-bold text-white block">{res.register}</span>
                    <span className={`text-xs font-black ${res.status === 'PASS' ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {labelFor(POS_CHECK_STATUS_LABELS, res.status)}
                    </span>
                    <p className="text-[11px] text-slate-400">{res.message}</p>
                  </div>
                ))}
              </div>

              <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 flex justify-between items-center text-xs font-bold">
                <span>Aşırı Satış (Oversell): <span className="text-emerald-400">{concurrencyResult.isOversell ? 'EVET (HATALI)' : 'HAYIR (BAŞARILI)'}</span></span>
                <span>Final Stok: <span className="text-amber-400">{concurrencyResult.finalStock} Adet</span></span>
              </div>

              <p className="text-xs font-bold text-emerald-400 bg-emerald-500/10 p-3 rounded-xl border border-emerald-500/20">
                {concurrencyResult.conclusion}
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RECEIPT PREVIEW TESTER */}
      {activeTab === 'RECEIPT' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Printer className="w-5 h-5 text-emerald-400" /> Termal Fiş Önizleme Paneli
            </h3>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setReceiptWidth('80mm');
                  fetchReceiptPreview('80mm');
                }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  receiptWidth === '80mm' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                80 mm Genişlik
              </button>
              <button
                onClick={() => {
                  setReceiptWidth('58mm');
                  fetchReceiptPreview('58mm');
                }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  receiptWidth === '58mm' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                58 mm Dar Genişlik
              </button>
            </div>
          </div>

          <div className="bg-amber-100 text-slate-900 p-6 rounded-2xl font-mono text-xs shadow-2xl space-y-2 border-4 border-amber-400/80">
            <pre className="whitespace-pre-wrap">{receiptPreview?.formattedText || 'Fiş hazırlanıyor...'}</pre>
          </div>
        </div>
      )}

      {/* TAB 5: SCANNER DIAGNOSTICS */}
      {activeTab === 'SCANNER' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 max-w-2xl">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Cpu className="w-5 h-5 text-purple-400" /> Fiziksel Barkod Okuyucu (HID) Canlı Test Paneli
            </h3>
            <button
              onClick={() => setScannerActive(!scannerActive)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                scannerActive ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
              }`}
            >
              {scannerActive ? 'Okuyucu Yakalamayı Durdur' : 'Okuyucu Yakalamayı Başlat'}
            </button>
          </div>

          {scannerActive && (
            <div className="bg-purple-500/10 border border-purple-500/30 p-4 rounded-xl text-xs text-purple-300 animate-pulse">
              Fiziksel barkod okuyucu bekleniyor. Herhangi bir barkod okutunuz...
            </div>
          )}

          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Son Okutulan 20 Barkod Logu</span>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 max-h-60 overflow-y-auto space-y-1 font-mono text-xs">
              {scannerLogs.length === 0 ? (
                <p className="text-slate-500 text-xs italic">Henüz okutulan barkod yok.</p>
              ) : (
                scannerLogs.map((log, i) => (
                  <div key={i} className="flex justify-between text-slate-300 border-b border-slate-800/60 pb-1">
                    <span>{log.code}</span>
                    <span className="text-slate-500 text-[10px]">{log.durationMs} ms | {log.timestamp}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: SHORTCUTS TESTER */}
      {activeTab === 'SHORTCUTS' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 max-w-2xl">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Terminal className="w-5 h-5 text-rose-400" /> Klavye Kısayol (Shortcut) Tester
          </h3>
          <p className="text-xs text-slate-400">
            Klavyenizden <strong>F2, F3, F4, F6, F7, F8, F9, F10, F12, Esc</strong> tuşlarına basarak algılama hızını doğrulayın.
          </p>

          <div className="bg-slate-950 p-6 rounded-2xl border border-rose-500/30 text-center space-y-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Son Algılanan Tuş</span>
            <p className="text-lg font-black text-rose-400">{detectedShortcut || 'Tuş Basımı Bekleniyor...'}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function fetchPresetBarcodes() {
  return [
    { label: 'Normal Stoklu Ürün', barcode: '869000000001', description: 'Stok: 50 Adet, Standart Fiyat' },
    { label: 'Son 1 Adet Ürün', barcode: '869000000002', description: 'Stok: 1 Adet, Eşzamanlı Satış Testine Uygun' },
    { label: 'Stoksuz Ürün (0 Adet)', barcode: '869000000003', description: 'Stok: 0 Adet, Yetersiz Stok Uyarısı' },
    { label: 'Geçersiz Barkod', barcode: '999999999999', description: 'Bulunamayan Barkod Hata Testi' },
  ];
}

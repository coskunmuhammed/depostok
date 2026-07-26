'use client';

import React, { useState, useEffect } from 'react';
import SvgLabelRenderer from '@/components/label/SvgLabelRenderer';
import { generatePrintCss, generateZplCode } from '@/lib/label/print-engine';
import { Printer, Settings, Eye, Sliders, CheckCircle2 } from 'lucide-react';

export default function ThermalLabelPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [widthMm, setWidthMm] = useState(50);
  const [heightMm, setHeightMm] = useState(30);
  const [dpi, setDpi] = useState(203);
  const [showCalibrationRules, setShowCalibrationRules] = useState(true);
  const [printQuantity, setPrintQuantity] = useState(1);
  const [printerFormat, setPrinterFormat] = useState<'HTML_SVG' | 'ZPL'>('HTML_SVG');
  const [zplCode, setZplCode] = useState('');

  useEffect(() => {
    fetch('/api/product')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setProducts(data.data);
          if (data.data.length > 0) {
            setSelectedProductId(data.data[0].id);
            if (data.data[0].variants?.length > 0) {
              setSelectedVariantId(data.data[0].variants[0].id);
            }
          }
        }
      })
      .catch((err) => console.error(err));
  }, []);

  const activeProduct = products.find((p) => p.id === selectedProductId);
  const activeVariant = activeProduct?.variants?.find((v: any) => v.id === selectedVariantId);
  const activeBarcode = activeVariant?.barcodes?.[0]?.code || 'DKX-0000000001';

  const handlePrint = () => {
    if (printerFormat === 'ZPL') {
      const zpl = generateZplCode(
        {
          productName: activeProduct?.name || 'Örnek Ürün',
          brandName: activeProduct?.brand?.name || 'DİDİM KIYI EXPORT',
          sku: activeVariant?.variantSku || 'SKU-SAMPLE',
          barcode: activeBarcode,
          size: activeVariant?.size,
          color: activeVariant?.color,
          price: activeProduct?.salePrice,
        },
        { widthMm, heightMm, dpi }
      );
      setZplCode(zpl);
      return;
    }

    // Trigger Browser Thermal Spooler Print
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const css = generatePrintCss({ widthMm, heightMm, dpi });
    const labelCardsHtml = Array.from({ length: printQuantity })
      .map(
        () => `
        <div class="label-card">
          <div style="font-weight:bold; font-size:10px;">${activeProduct?.brand?.name || 'DİDİM KIYI EXPORT'}</div>
          <div style="font-size:10px;">${activeProduct?.name || 'Ürün Adı'}</div>
          <div style="font-size:8px;">SKU: ${activeVariant?.variantSku} | Beden: ${activeVariant?.size}</div>
          <div style="font-size:12px; font-weight:bold; margin-top:2px;">${activeBarcode}</div>
        </div>
      `
      )
      .join('');

    printWindow.document.write(`
      <html>
        <head>
          <style>${css}</style>
        </head>
        <body>
          ${labelCardsHtml}
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
            <Printer className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-white">TERMAL ETİKET KALİBRASYON & BASKI MOTORU</h1>
            <p className="text-xs text-slate-400">Zebra, Xprinter, Godex, Argox & TSC Kalibrasyonu</p>
          </div>
        </div>

        <button
          onClick={handlePrint}
          className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs shadow-lg flex items-center space-x-2 transition-all"
        >
          <Printer className="w-4 h-4" />
          <span>Yazdır ({printQuantity} Adet)</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Settings Panel */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-2">
            <Settings className="w-4 h-4 text-amber-400" />
            <span>Etiket & Yazıcı Ayarları</span>
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Şablon Ölçüsü</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { w: 50, h: 30, label: '50x30 mm (Std)' },
                { w: 40, h: 20, label: '40x20 mm' },
                { w: 40, h: 30, label: '40x30 mm' },
                { w: 50, h: 40, label: '50x40 mm' },
              ].map((size) => (
                <button
                  key={size.label}
                  type="button"
                  onClick={() => {
                    setWidthMm(size.w);
                    setHeightMm(size.h);
                  }}
                  className={`p-2 border text-xs rounded-xl transition-all ${
                    widthMm === size.w && heightMm === size.h
                      ? 'border-amber-500 bg-amber-500/10 text-amber-300 font-bold'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">DPI Çözünürlük</label>
            <div className="grid grid-cols-2 gap-2">
              {[203, 300].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDpi(d)}
                  className={`p-2 border text-xs rounded-xl transition-all ${
                    dpi === d
                      ? 'border-amber-500 bg-amber-500/10 text-amber-300 font-bold'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  {d} DPI ({d === 203 ? '8 dot/mm' : '12 dot/mm'})
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Baskı Adedi</label>
            <input
              type="number"
              min={1}
              max={500}
              value={printQuantity}
              onChange={(e) => setPrintQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Yazıcı Formatı</label>
            <select
              value={printerFormat}
              onChange={(e) => setPrinterFormat(e.target.value as any)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
            >
              <option value="HTML_SVG">HTML/SVG Tarayıcı Spooler (Xprinter/TSC/Zebra)</option>
              <option value="ZPL">Zebra ZPL II Ham Kod Çıktısı</option>
            </select>
          </div>

          <div className="pt-2">
            <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showCalibrationRules}
                onChange={(e) => setShowCalibrationRules(e.target.checked)}
                className="rounded border-slate-800 bg-slate-950 text-amber-500"
              />
              <span>Cetvel & Kalibrasyon Çizgilerini Göster</span>
            </label>
          </div>
        </div>

        {/* Product Selector & Live Preview */}
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-2">
              <Eye className="w-4 h-4 text-cyan-400" />
              <span>Canlı Etiket Önizleme ({widthMm}x{heightMm}mm)</span>
            </h2>
          </div>

          {/* Product Selectors */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Ürün Seçin</label>
              <select
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  const prod = products.find((p) => p.id === e.target.value);
                  if (prod?.variants?.length > 0) {
                    setSelectedVariantId(prod.variants[0].id);
                  }
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-white outline-none"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.mainSku})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Varyant Seçin</label>
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-white outline-none"
              >
                {activeProduct?.variants?.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.size} / {v.color} - {v.barcodes?.[0]?.code || 'Barkodsuz'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Render Canvas */}
          <div className="bg-slate-950 border border-slate-800 p-8 rounded-2xl flex justify-center items-center">
            <SvgLabelRenderer
              productName={activeProduct?.name || 'Örnek Giyim Ürünü'}
              brandName={activeProduct?.brand?.name || 'DİDİM KIYI EXPORT'}
              sku={activeVariant?.variantSku || 'SKU-001'}
              barcode={activeBarcode}
              size={activeVariant?.size || 'M'}
              color={activeVariant?.color || 'Siyah'}
              price={activeProduct?.salePrice || 299.9}
              widthMm={widthMm}
              heightMm={heightMm}
              dpi={dpi}
              showCalibrationRules={showCalibrationRules}
            />
          </div>

          {printerFormat === 'ZPL' && zplCode && (
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-slate-400 block">ZPL II Kodu</span>
              <textarea
                readOnly
                rows={5}
                value={zplCode}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[10px] text-amber-300 outline-none"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

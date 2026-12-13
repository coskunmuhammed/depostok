'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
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
        if (data.success && data.data && data.data.length > 0) {
          setProducts(data.data);
          setSelectedProductId(data.data[0].id);
          if (data.data[0].variants?.length > 0) {
            setSelectedVariantId(data.data[0].variants[0].id);
          }
        }
      })
      .catch((err) => console.error(err));
  }, []);

  const activeProduct = products.find((p) => p.id === selectedProductId);
  const activeVariant = activeProduct?.variants?.find((v: any) => v.id === selectedVariantId);
  const activeBarcode = activeVariant?.barcodes?.[0]?.code || '868000100102';

  const handlePrint = () => {
    if (printerFormat === 'ZPL') {
      const zpl = generateZplCode(
        {
          productName: activeProduct?.name || 'Slim Fit Pamuk Polo Tişört',
          brandName: activeProduct?.brand?.name || 'DİDİM KIYI EXPORT',
          sku: activeVariant?.variantSku || 'TSH-POLO-01-BLK-M',
          barcode: activeBarcode,
          size: activeVariant?.size || 'M',
          color: activeVariant?.color || 'Siyah',
          price: activeProduct?.salePrice || 450,
        },
        { widthMm, heightMm, dpi }
      );
      setZplCode(zpl);
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const css = generatePrintCss({ widthMm, heightMm, dpi });
    const labelCardsHtml = Array.from({ length: printQuantity })
      .map(
        () => `
        <div class="label-card">
          <div style="font-weight:bold; font-size:10px;">${activeProduct?.brand?.name || 'DİDİM KIYI EXPORT'}</div>
          <div style="font-size:10px;">${activeProduct?.name || 'Slim Fit Pamuk Polo Tişört'}</div>
          <div style="font-size:8px;">SKU: ${activeVariant?.variantSku || 'TSH-POLO-01-BLK-M'} | Beden: ${activeVariant?.size || 'M'}</div>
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
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Termal Etiket Baskı & Kalibrasyon Motoru"
        subtitle="Zebra, Xprinter, Godex, Argox ve TSC termal yazıcı etiket basım kalibrasyonu."
        breadcrumbs={[{ label: 'Barkod ve Etiket' }]}
        actions={
          <button
            onClick={handlePrint}
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Yazdır ({printQuantity} Adet)</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Settings Panel */}
        <div className="bg-white border border-slate-200 p-5 rounded-2xl space-y-4 shadow-xs">
          <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
            <Settings className="w-4 h-4 text-amber-600" />
            <span>Etiket & Yazıcı Ayarları</span>
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Şablon Ölçüsü</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { w: 50, h: 30, label: '50x30 mm (Standart)' },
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
                      ? 'border-slate-900 bg-slate-900 text-white font-bold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">DPI Çözünürlük</label>
            <div className="grid grid-cols-2 gap-2">
              {[203, 300].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDpi(d)}
                  className={`p-2 border text-xs rounded-xl transition-all ${
                    dpi === d
                      ? 'border-slate-900 bg-slate-900 text-white font-bold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {d} DPI ({d === 203 ? '8 nokta/mm' : '12 nokta/mm'})
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Baskı Adedi</label>
            <input
              type="number"
              min={1}
              max={500}
              value={printQuantity}
              onChange={(e) => setPrintQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Yazıcı Formatı</label>
            <select
              value={printerFormat}
              onChange={(e) => setPrinterFormat(e.target.value as any)}
              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-semibold text-slate-900 outline-none"
            >
              <option value="HTML_SVG">HTML/SVG Tarayıcı Yazdırma (Xprinter/TSC/Zebra)</option>
              <option value="ZPL">Zebra ZPL II Ham Kod Çıktısı</option>
            </select>
          </div>

          <div className="pt-2">
            <label className="flex items-center space-x-2 text-xs text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={showCalibrationRules}
                onChange={(e) => setShowCalibrationRules(e.target.checked)}
                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>Cetvel & Kalibrasyon Çizgilerini Göster</span>
            </label>
          </div>
        </div>

        {/* Live Preview Canvas */}
        <div className="md:col-span-2 bg-white border border-slate-200 p-5 rounded-2xl space-y-5 shadow-xs">
          <div className="flex justify-between items-center">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
              <Eye className="w-4 h-4 text-sky-600" />
              <span>Canlı Etiket Önizleme ({widthMm}x{heightMm}mm)</span>
            </h2>
          </div>

          <div className="bg-slate-50 border border-slate-200 p-8 rounded-2xl flex justify-center items-center">
            <SvgLabelRenderer
              productName={activeProduct?.name || 'Slim Fit Pamuk Polo Tişört'}
              brandName={activeProduct?.brand?.name || 'DİDİM KIYI EXPORT'}
              sku={activeVariant?.variantSku || 'TSH-POLO-01-BLK-M'}
              barcode={activeBarcode}
              size={activeVariant?.size || 'M'}
              color={activeVariant?.color || 'Siyah'}
              price={activeProduct?.salePrice || 450.00}
              widthMm={widthMm}
              heightMm={heightMm}
              dpi={dpi}
              showCalibrationRules={showCalibrationRules}
            />
          </div>

          {printerFormat === 'ZPL' && zplCode && (
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-slate-500 font-bold block">ZPL II Kodu</span>
              <textarea
                readOnly
                rows={5}
                value={zplCode}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 font-mono text-[10px] text-amber-400 outline-none"
              />
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

'use client';

import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';

interface SvgLabelRendererProps {
  productName: string;
  brandName?: string;
  sku: string;
  barcode: string;
  size?: string;
  color?: string;
  price?: number | string;
  widthMm?: number;
  heightMm?: number;
  dpi?: number;
  showCalibrationRules?: boolean;
}

export default function SvgLabelRenderer({
  productName,
  brandName = 'DIDIM KIYI EXPORT',
  sku,
  barcode,
  size,
  color,
  price,
  widthMm = 50,
  heightMm = 30,
  dpi = 203,
  showCalibrationRules = false,
}: SvgLabelRendererProps) {
  const barcodeRef = useRef<SVGSVGElement | null>(null);
  const qrRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (barcodeRef.current && barcode) {
      try {
        JsBarcode(barcodeRef.current, barcode, {
          format: barcode.length === 13 ? 'EAN13' : 'CODE128',
          width: 1.8,
          height: 35,
          displayValue: true,
          fontSize: 10,
          margin: 2,
        });
      } catch (err) {
        // Fallback to Code128 if EAN13 invalid
        try {
          JsBarcode(barcodeRef.current, barcode, {
            format: 'CODE128',
            width: 1.8,
            height: 35,
            displayValue: true,
            fontSize: 10,
            margin: 2,
          });
        } catch (e) {
          console.error('Barcode render error:', e);
        }
      }
    }

    if (qrRef.current && barcode) {
      QRCode.toCanvas(qrRef.current, barcode, { width: 45, margin: 0 }, (err) => {
        if (err) console.error('QR render error:', err);
      });
    }
  }, [barcode]);

  return (
    <div
      className="bg-white text-black font-sans box-border p-1 relative flex flex-col justify-between items-center text-center overflow-hidden border border-slate-300"
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
      }}
    >
      {showCalibrationRules && (
        <div className="absolute inset-0 border border-dashed border-red-500 pointer-events-none flex justify-between items-between text-[8px] text-red-500">
          <span>0mm</span>
          <span>{widthMm}mm</span>
        </div>
      )}

      {/* Brand Header */}
      <div className="w-full flex justify-between items-center border-b border-black/20 pb-0.5 mb-0.5">
        <span className="font-extrabold text-[9px] uppercase tracking-wider truncate">
          {brandName}
        </span>
        {price && (
          <span className="font-black text-[11px] text-black">
            {Number(price).toLocaleString('tr-TR')} ₺
          </span>
        )}
      </div>

      {/* Product Title */}
      <div className="w-full text-left line-clamp-1 font-bold text-[9px] leading-tight">
        {productName}
      </div>

      {/* Size & Color */}
      <div className="w-full flex justify-between text-[8px] font-mono text-slate-700 my-0.5">
        <span>SKU: {sku}</span>
        <span>
          {size && `B: ${size}`} {color && `R: ${color}`}
        </span>
      </div>

      {/* Barcode SVG & QR Canvas */}
      <div className="w-full flex justify-center items-center my-0.5">
        <svg ref={barcodeRef} className="max-w-full max-h-[35px]" />
      </div>
    </div>
  );
}

export interface LabelDimensions {
  widthMm: number;
  heightMm: number;
  dpi: number;
  offsetXMm?: number;
  offsetYMm?: number;
}

export interface LabelElementData {
  productName: string;
  brandName?: string;
  sku: string;
  barcode: string;
  size?: string;
  color?: string;
  price?: number | string;
  currency?: string;
  logoUrl?: string;
}

/**
 * Convert millimeters to pixels at specified DPI
 */
export function mmToPx(mm: number, dpi = 203): number {
  return Math.round((mm * dpi) / 25.4);
}

/**
 * Convert millimeters to dots at specified DPI
 */
export function mmToDots(mm: number, dpi = 203): number {
  return Math.round((mm * dpi) / 25.4);
}

/**
 * Generate ZPL II code string for Zebra & ZPL-compatible printers
 */
export function generateZplCode(data: LabelElementData, dim: LabelDimensions): string {
  const dotsW = mmToDots(dim.widthMm, dim.dpi);
  const dotsH = mmToDots(dim.heightMm, dim.dpi);
  const offX = mmToDots(dim.offsetXMm || 0, dim.dpi);
  const offY = mmToDots(dim.offsetYMm || 0, dim.dpi);

  return `
^XA
^PW${dotsW}
^LL${dotsH}
^LH${offX},${offY}
^CI28
^FO20,20^A0N,28,28^FD${data.brandName || 'DIDIM KIYI EXPORT'}^FS
^FO20,55^A0N,24,24^FD${data.productName.substring(0, 24)}^FS
^FO20,85^A0N,22,22^FDSKU: ${data.sku}^FS
^FO20,110^A0N,22,22^FDBEDEN: ${data.size || '-'}  RENK: ${data.color || '-'}^FS
^FO20,140^BY2,3,60^BCN,60,Y,N,N^FD${data.barcode}^FS
${data.price ? `^FO250,220^A0N,32,32^FD${data.price} TL^FS` : ''}
^XZ
  `.trim();
}

/**
 * Generate CSS @media print style string
 */
export function generatePrintCss(dim: LabelDimensions): string {
  return `
@media print {
  @page {
    size: ${dim.widthMm}mm ${dim.heightMm}mm;
    margin: 0;
  }
  html, body {
    width: ${dim.widthMm}mm;
    height: ${dim.heightMm}mm;
    margin: 0;
    padding: 0;
    background: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .label-card {
    width: ${dim.widthMm}mm;
    height: ${dim.heightMm}mm;
    box-sizing: border-box;
    padding: 2mm;
    page-break-after: always;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    text-align: center;
    position: relative;
    overflow: hidden;
  }
}
  `.trim();
}

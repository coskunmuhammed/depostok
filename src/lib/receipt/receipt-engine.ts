import { prisma, withTenantTransaction } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';

export type ReceiptWidth = '80mm' | '58mm';

export interface SaleReceiptData {
  saleNumber: string;
  storeName?: string;
  registerCode?: string;
  cashierName?: string;
  completedAt: Date | string;
  items: Array<{
    productName: string;
    size?: string;
    color?: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discount: number;
  vatAmount: number;
  finalAmount: number;
  payments: Array<{
    paymentType: string;
    amount: number;
  }>;
  isCopy?: boolean;
  copyNumber?: number;
  footerNote?: string;
  width?: ReceiptWidth;
}

export interface PrintOptions {
  width?: ReceiptWidth;
  printerName?: string;
  autoPrint?: boolean;
}

export interface PrintResult {
  success: boolean;
  htmlContent: string;
  copyNumber: number;
  message?: string;
}

export interface ReceiptPrinterProvider {
  name: string;
  printReceipt(data: SaleReceiptData, options?: PrintOptions): Promise<PrintResult>;
}

export class BrowserPrintProvider implements ReceiptPrinterProvider {
  name = 'BrowserPrintProvider';

  async printReceipt(data: SaleReceiptData, options?: PrintOptions): Promise<PrintResult> {
    const htmlContent = generateReceiptHtml(data, options?.width || data.width || '80mm');
    return {
      success: true,
      htmlContent,
      copyNumber: data.copyNumber || 1,
    };
  }
}

export class PdfReceiptProvider implements ReceiptPrinterProvider {
  name = 'PdfReceiptProvider';

  async printReceipt(data: SaleReceiptData, options?: PrintOptions): Promise<PrintResult> {
    const htmlContent = generateReceiptHtml(data, options?.width || data.width || '80mm');
    return {
      success: true,
      htmlContent,
      copyNumber: data.copyNumber || 1,
      message: 'PDF önizleme hazırlandı.',
    };
  }
}

export class FutureEscPosProvider implements ReceiptPrinterProvider {
  name = 'FutureEscPosProvider';

  async printReceipt(data: SaleReceiptData, options?: PrintOptions): Promise<PrintResult> {
    const htmlContent = generateReceiptHtml(data, options?.width || data.width || '80mm');
    return {
      success: true,
      htmlContent,
      copyNumber: data.copyNumber || 1,
      message: 'ESC/POS direkt yazdırma sürücüsü henüz tanımlı değil. BrowserPrint kullanılıyor.',
    };
  }
}

export class FutureFiscalDeviceProvider implements ReceiptPrinterProvider {
  name = 'FutureFiscalDeviceProvider';

  async printReceipt(data: SaleReceiptData, options?: PrintOptions): Promise<PrintResult> {
    const htmlContent = generateReceiptHtml(data, options?.width || data.width || '80mm');
    return {
      success: true,
      htmlContent,
      copyNumber: data.copyNumber || 1,
      message: 'Resmi ÖKC / Mali Cihaz Entegrasyon Altyapısı (Gelecek Sürüm).',
    };
  }
}

/**
 * Generate Responsive & Pixel-Accurate Thermal Receipt HTML/CSS
 */
export function generateReceiptHtml(data: SaleReceiptData, width: ReceiptWidth = '80mm'): string {
  const is58 = width === '58mm';
  const widthPx = is58 ? '216px' : '300px';
  const fontSize = is58 ? '11px' : '12px';
  const headerFontSize = is58 ? '14px' : '16px';

  const dateStr = new Date(data.completedAt).toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const paymentLabels: Record<string, string> = {
    CASH: 'Nakit',
    CREDIT_CARD: 'Kredi Kartı',
    DEBIT_CARD: 'Banka Kartı',
    BANK_TRANSFER: 'Havale/EFT',
    OTHER: 'Diğer',
  };

  const footerText = data.footerNote || 'Bu çıktı sistem içi satış bilgi belgesidir.';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Satış Bilgi Fişi - ${data.saleNumber}</title>
  <style>
    @media print {
      @page {
        size: ${width} auto;
        margin: 0;
      }
      body {
        margin: 0;
        padding: 4px;
      }
    }
    body {
      font-family: 'Courier New', Courier, monospace, sans-serif;
      width: ${widthPx};
      margin: 0 auto;
      padding: 8px;
      background: #fff;
      color: #000;
      font-size: ${fontSize};
      line-height: 1.3;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .divider {
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    .double-divider {
      border-top: 2px dashed #000;
      margin: 6px 0;
    }
    .header-title {
      font-size: ${headerFontSize};
      font-weight: bold;
      margin-bottom: 4px;
    }
    .badge-copy {
      display: inline-block;
      border: 2px solid #000;
      padding: 2px 8px;
      font-weight: bold;
      font-size: 14px;
      margin: 4px 0;
    }
    .flex-row {
      display: flex;
      justify-content: space-between;
    }
    .item-table {
      width: 100%;
      border-collapse: collapse;
    }
    .item-table td {
      padding: 2px 0;
      vertical-align: top;
    }
    .total-row {
      font-size: ${is58 ? '13px' : '14px'};
      font-weight: bold;
    }
    .footer-notice {
      font-size: 10px;
      margin-top: 8px;
      text-transform: uppercase;
    }
  </style>
</head>
<body>
  <div class="text-center">
    <div class="header-title">${data.storeName || 'DİDİM KIYI EXPORT'}</div>
    <div>SATIŞ BİLGİ FİŞİ</div>
    ${data.isCopy ? `<div class="badge-copy">*** KOPYA (Baskı #${data.copyNumber}) ***</div>` : ''}
  </div>

  <div class="divider"></div>

  <div class="flex-row"><span>Tarih:</span><span>${dateStr}</span></div>
  <div class="flex-row"><span>Satış No:</span><span class="bold">${data.saleNumber}</span></div>
  ${data.registerCode ? `<div class="flex-row"><span>Kasa:</span><span>${data.registerCode}</span></div>` : ''}
  ${data.cashierName ? `<div class="flex-row"><span>Kasiyer:</span><span>${data.cashierName}</span></div>` : ''}

  <div class="divider"></div>

  <table class="item-table">
    ${data.items
      .map(
        (item) => `
      <tr>
        <td colspan="2" class="bold">${item.productName} ${item.size ? `(${item.size})` : ''}</td>
      </tr>
      <tr>
        <td>${item.quantity} x ${item.unitPrice.toFixed(2)} ₺</td>
        <td class="text-right bold">${item.lineTotal.toFixed(2)} ₺</td>
      </tr>
    `
      )
      .join('')}
  </table>

  <div class="divider"></div>

  <div class="flex-row"><span>Ara Toplam:</span><span>${data.subtotal.toFixed(2)} ₺</span></div>
  ${data.discount > 0 ? `<div class="flex-row"><span>İndirim:</span><span>-${data.discount.toFixed(2)} ₺</span></div>` : ''}
  <div class="flex-row"><span>KDV Dahil:</span><span>${data.vatAmount.toFixed(2)} ₺</span></div>
  <div class="divider"></div>
  <div class="flex-row total-row"><span>TOPLAM:</span><span>${data.finalAmount.toFixed(2)} ₺</span></div>

  <div class="divider"></div>

  <div class="bold">Ödeme Şekli:</div>
  ${data.payments
    .map(
      (p) => `
    <div class="flex-row">
      <span>${paymentLabels[p.paymentType] || p.paymentType}:</span>
      <span>${p.amount.toFixed(2)} ₺</span>
    </div>
  `
    )
    .join('')}

  <div class="double-divider"></div>

  <div class="text-center">
    <div class="bold">Teşekkür Ederiz</div>
    <div class="footer-notice">${footerText}</div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Main Receipt Printing & Reprint Logging Service Engine
 */
export class ReceiptPrintEngine {
  private provider: ReceiptPrinterProvider;

  constructor(provider?: ReceiptPrinterProvider) {
    this.provider = provider || new BrowserPrintProvider();
  }

  setProvider(provider: ReceiptPrinterProvider) {
    this.provider = provider;
  }

  async printSaleReceipt(
    auth: AuthContext,
    saleId: string,
    options?: PrintOptions
  ): Promise<PrintResult> {
    return withTenantTransaction(auth.tenantId, async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { id: saleId, tenantId: auth.tenantId },
        include: {
          items: true,
          payments: true,
          register: true,
          user: true,
          receiptLogs: true,
        },
      });

      if (!sale) throw new AppError('Satış kaydı bulunamadı.');

      const isReprint = sale.receiptLogs.length > 0;
      const copyNumber = sale.receiptLogs.length + 1;
      const printType = isReprint ? 'REPRINT' : 'INITIAL';

      if (isReprint && !auth.roles.includes('ADMIN') && !auth.permissions.includes('RETAIL_RECEIPT_REPRINT')) {
        throw new AppError('Fişi tekrar basma yetkiniz bulunmamaktadır.', 403);
      }

      // Fetch footer note setting from SystemSetting
      const footerSetting = await tx.systemSetting.findFirst({
        where: { tenantId: auth.tenantId, key: 'receiptFooterText' },
      });
      const footerNote = footerSetting?.value || 'Bu çıktı sistem içi satış bilgi belgesidir.';

      const receiptData: SaleReceiptData = {
        saleNumber: sale.saleNumber,
        storeName: 'DİDİM KIYI EXPORT',
        registerCode: sale.register?.code || 'KASA-01',
        cashierName: sale.user.name,
        completedAt: sale.completedAt || sale.createdAt,
        items: sale.items.map((i) => ({
          productName: i.productNameSnapshot || 'Ürün',
          size: i.sizeSnapshot || undefined,
          color: i.colorSnapshot || undefined,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice),
          lineTotal: Number(i.lineTotal),
        })),
        subtotal: Number(sale.subtotal),
        discount: Number(sale.discount),
        vatAmount: Number(sale.vatAmount),
        finalAmount: Number(sale.finalAmount),
        payments: sale.payments.map((p) => ({
          paymentType: p.paymentType,
          amount: Number(p.amount),
        })),
        isCopy: isReprint,
        copyNumber,
        footerNote,
        width: options?.width || '80mm',
      };

      const result = await this.provider.printReceipt(receiptData, options);

      // Log receipt print
      await tx.receiptPrintLog.create({
        data: {
          tenantId: auth.tenantId,
          saleId: sale.id,
          userId: auth.userId,
          printType,
          copyNumber,
          printerName: options?.printerName || this.provider.name,
        },
      });

      await createAuditLog(
        {
          tenantId: auth.tenantId,
          userId: auth.userId,
          action: isReprint ? 'RETAIL_RECEIPT_REPRINT' : 'RETAIL_RECEIPT_PRINT',
          entity: 'ReceiptPrintLog',
          entityId: sale.id,
          details: { saleNumber: sale.saleNumber, copyNumber, printType },
        },
        tx
      );

      return result;
    });
  }
}

// Intent: the panel is in Turkish, so a printed receipt names every payment type in Turkish.
import { it, expect } from 'vitest';
import { generateReceiptHtml } from '../src/lib/receipt/receipt-engine';

it('names gift card and bank transfer payments in Turkish on the receipt', () => {
  const html = generateReceiptHtml({
    saleNumber: 'SAL-000123',
    storeName: 'Didim Kıyı Mağaza',
    registerCode: 'KASA-01',
    cashierName: 'Ayşe Yılmaz',
    completedAt: '2026-12-13T10:30:00.000Z',
    items: [{ productName: 'Keten Gömlek', size: 'M', color: 'Beyaz', quantity: 1, unitPrice: 500, lineTotal: 500 }],
    subtotal: 500,
    discount: 0,
    vatAmount: 83.33,
    finalAmount: 500,
    payments: [
      { paymentType: 'GIFT_CARD', amount: 150 },
      { paymentType: 'TRANSFER', amount: 350 },
    ],
  });

  expect(html).toContain('<span>Hediye Kartı:</span>');
  expect(html).toContain('<span>Havale / EFT:</span>');
  expect(html).not.toContain('GIFT_CARD');
  expect(html).not.toContain('TRANSFER');
});

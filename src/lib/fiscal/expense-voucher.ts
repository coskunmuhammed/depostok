// Gider pusulası: the document for goods a consumer brings back, since the fiscal device has no
// return receipt. KDV is shown apart and the original receipt is named (KDV Uygulama Tebliği I/B-11.1).
import { withTenantTransaction } from '@/lib/prisma';
import type { AuthContext } from '@/lib/auth-context';
import { AppError } from '@/lib/errors/app-error';
import { isBusinessBuyer } from '@/lib/services/fiscal-service';

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tl = (n: number) => `${n.toFixed(2)} ₺`;

export function expenseVoucherHtml(auth: AuthContext, returnId: string): Promise<string> {
  return withTenantTransaction(auth.tenantId, async (tx) => {
    const found = await tx.salesReturn.findFirst({
      where: { id: returnId },
      include: {
        items: { include: { variant: { include: { product: true } } } },
        sale: { include: { items: true, fiscalDocument: true, eInvoice: true, customer: true } },
      },
    });
    if (!found) throw new AppError('İade kaydı bulunamadı.', 404);
    if (isBusinessBuyer(found.sale.eInvoice)) {
      throw new AppError('Alıcı VKN’li bir işletme: bu iadenin belgesi alıcının iade faturasıdır, gider pusulası düzenlenmez.', 409);
    }
    const receipt = found.sale.fiscalDocument;
    const date = (d: Date) => d.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
    // An invoiced sale's document is the invoice; what the register printed for it is only an information slip.
    const invoice = found.sale.eInvoice?.status === 'ISSUED' ? found.sale.eInvoice : null;
    if (!receipt && !invoice) throw new AppError('Bu iadenin satışı yazar kasa fişiyle ya da faturayla yapılmamış.', 409);
    const source = invoice
      ? `e-Arşiv faturası: ${escape(invoice.number ?? invoice.id)}, ${date(invoice.createdAt)}`
      : `yazar kasa fişi: Z ${receipt!.zNo}, fiş ${escape(receipt!.receiptNo)}, ${date(receipt!.createdAt)}`;
    const company = await tx.company.findFirst({ where: { tenantId: auth.tenantId } });

    let vatTotal = 0;
    let grossTotal = 0;
    const rows = found.items.map((item) => {
      const sold = found.sale.items.find((i) => i.variantId === item.variantId);
      const rate = Number(sold?.vatRate ?? item.variant.product.vatRate);
      const gross = Number(item.refundPrice) * item.quantity;
      const vat = gross - gross / (1 + rate / 100);
      vatTotal += vat;
      grossTotal += gross;
      const name = [item.variant.product.name, item.variant.size, item.variant.color].filter(Boolean).join(' ');
      return `<tr><td>${escape(name)}</td><td>${item.quantity}</td><td>%${rate}</td><td>${tl(gross - vat)}</td><td>${tl(vat)}</td><td>${tl(gross)}</td></tr>`;
    });
    const buyer = found.sale.customer ? `${found.sale.customer.firstName} ${found.sale.customer.lastName}` : '';

    return `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><title>Gider Pusulası ${escape(found.returnNumber)}</title>
<style>body{font-family:sans-serif;max-width:190mm;margin:16px auto;color:#000;background:#fff}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #000;padding:4px 8px;text-align:left}.line{margin:6px 0}.sign{display:flex;justify-content:space-between;margin-top:48px}</style></head>
<body>
<h2>GİDER PUSULASI</h2>
<div class="line">${escape(company?.name ?? '')} — ${escape(company?.taxOffice ?? '')} ${escape(company?.taxNumber ?? '')}</div>
<div class="line">No: ${escape(found.returnNumber)} · Tarih: ${date(found.createdAt)}</div>
<div class="line">İade edilen satışın ${source} (ektedir / ibraz edilemedi)</div>
<table><tr><th>Mal</th><th>Adet</th><th>KDV</th><th>Matrah</th><th>KDV tutarı</th><th>Toplam</th></tr>${rows.join('')}
<tr><th colspan="3">Genel toplam</th><th>${tl(grossTotal - vatTotal)}</th><th>${tl(vatTotal)}</th><th>${tl(grossTotal)}</th></tr></table>
<div class="line">İade eden: ${escape(buyer) || '.......................................'} · T.C. kimlik no: .......................................</div>
<div class="line">Adres: ..........................................................................................</div>
<div class="sign"><span>Teslim eden (imza)</span><span>Teslim alan (imza)</span></div>
</body></html>`;
  });
}

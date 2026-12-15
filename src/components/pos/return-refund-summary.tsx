'use client';

import type { ReturnRefund, ReturnRefundLine } from '@/lib/services/sales-return-service';
import { formatCurrency } from '@/lib/utils/currency-parser';
import { formatNumber } from '@/lib/formatters';
import { PAYMENT_TYPE_LABELS, labelFor } from '@/lib/status-labels';

function describe(line: ReturnRefundLine): { name: string; how: string; warning?: string } {
  switch (line.paymentType) {
    case 'CASH':
      return { name: 'Nakit', how: 'kasadan ödenir' };
    case 'GIFT_CARD':
      if (!line.cardCode) return { name: 'Hediye kartı', how: 'kart kaydı yok, geri yüklenmez' };
      return {
        name: `Hediye kartı ${line.cardCode}`,
        how: 'karta geri yüklenir',
        warning: line.cardUsable ? undefined : 'Kart iptal edilmiş ya da süresi dolmuş: yüklenen bakiye harcanamaz.',
      };
    case 'LOYALTY_POINTS':
      if (!line.points) return { name: 'Sadakat puanı', how: 'puan kaydı yok, geri yüklenmez' };
      return { name: `Sadakat puanı (${formatNumber(line.points)} puan)`, how: 'puan hesabına geri yüklenir' };
    case 'CREDIT_CARD':
    case 'DEBIT_CARD':
      return { name: labelFor(PAYMENT_TYPE_LABELS, line.paymentType), how: 'karta iade edilir' };
    case 'BANK_TRANSFER':
    case 'TRANSFER':
      return { name: labelFor(PAYMENT_TYPE_LABELS, line.paymentType), how: 'hesaba iade edilir' };
    default:
      return { name: labelFor(PAYMENT_TYPE_LABELS, line.paymentType), how: 'ödendiği yolla iade edilir' };
  }
}

/** What the chosen return gives back, split over the ways the sale was paid. */
export function ReturnRefundSummary({ refund, error, loading }: { refund: ReturnRefund | null; error: string; loading: boolean }) {
  if (!refund && !error) return null;
  return (
    <section
      aria-label="Geri ödeme"
      aria-busy={loading}
      className={`p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs space-y-2 ${loading ? 'opacity-60' : ''}`}
    >
      {error ? (
        <p className="text-rose-400 font-bold">{error}</p>
      ) : (
        refund && (
          <>
            <div className="flex justify-between font-extrabold text-white text-sm">
              <span>Geri ödenecek</span>
              <span>{formatCurrency(refund.total)}</span>
            </div>
            <ul className="space-y-1.5">
              {refund.lines.map((line, i) => {
                const { name, how, warning } = describe(line);
                return (
                  <li key={i} className="space-y-0.5">
                    <div className="flex justify-between gap-3 text-slate-300">
                      <span>
                        <strong className="text-white">{name}</strong> · {how}
                      </span>
                      <span className="font-bold text-white whitespace-nowrap">{formatCurrency(line.amount)}</span>
                    </div>
                    {warning && <p className="text-amber-300">{warning}</p>}
                  </li>
                );
              })}
            </ul>
            {refund.pointsTakenBack > 0 && (
              <p className="text-slate-400 border-t border-slate-800 pt-2">
                Bu satıştan kazanılan {formatNumber(refund.pointsTakenBack)} puan müşterinin hesabından düşülür.
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}

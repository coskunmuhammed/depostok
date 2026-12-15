'use client';

import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { FormError } from '@/components/ui/FormError';
import { useApi } from '@/lib/client/use-api';
import { formatCurrency, formatDate } from '@/lib/formatters';

const MOVEMENT_TYPES: Record<string, string> = {
  CASH_IN: 'Nakit girişi',
  CASH_OUT: 'Nakit çıkışı',
  RETURN_CASH_OUT: 'İade ödemesi',
};

function Line({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${strong ? 'font-extrabold border-t border-slate-300 mt-1 pt-2' : ''}`}>
      <span>{label}</span>
      <span className="text-right tabular-nums">{value}</span>
    </div>
  );
}

export default function ZReportPage() {
  const sessions = useApi<any[]>('/api/v1/pos/reports/sessions');
  const [chosen, setChosen] = useState('');
  const sessionId = chosen || sessions.data?.[0]?.id || '';
  const report = useApi<any>(sessionId ? `/api/v1/pos/reports/end-of-day?registerSessionId=${sessionId}` : null);
  // While another session loads, the previous report is still in `data`.
  const data = report.data?.session.id === sessionId ? report.data : null;
  const f = data?.financials;
  const money = (value: number | null) => (value === null ? '-' : formatCurrency(value));

  return (
    <AppShell>
      {/* Printing puts only the report on paper, not the menu and the picker around it. */}
      <style>{`@media print {
        body * { visibility: hidden; }
        #z-report, #z-report * { visibility: visible; }
        #z-report { position: absolute; left: 0; top: 0; width: 100%; border: 0; box-shadow: none; }
      }`}</style>

      <PageHeader
        title="Gün Sonu Raporu"
        subtitle="Kasa oturumunun satış, ödeme ve nakit özeti"
        actions={
          <button
            onClick={() => window.print()}
            disabled={!data}
            className="inline-flex items-center gap-2 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            Yazdır
          </button>
        }
      />

      <div className="max-w-xl space-y-4">
        <label className="block text-xs font-bold text-slate-600">
          Kasa oturumu
          <select value={sessionId} onChange={(e) => setChosen(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg p-2 text-xs font-semibold">
            {sessions.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.register.code} · {formatDate(s.openedAt, true)} · {s.user.name} · {s.status === 'OPEN' ? 'Açık' : 'Kapalı'}
              </option>
            ))}
          </select>
        </label>

        <FormError message={sessions.error || report.error} />
        {sessions.data?.length === 0 && <p className="text-sm text-slate-500">Henüz açılmış bir kasa oturumu yok.</p>}

        {data && (
          <div id="z-report" className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 text-xs text-slate-800 space-y-4">
            <div className="text-center">
              <h2 className="text-base font-extrabold">GÜN SONU RAPORU</h2>
              <div className="font-semibold">{data.register.branchName} · {data.register.name} ({data.register.code})</div>
              <div>Kasiyer: {data.cashier.name}</div>
              <div>Açılış: {formatDate(data.session.openedAt, true)}</div>
              <div>{data.session.closedAt ? `Kapanış: ${formatDate(data.session.closedAt, true)}` : 'Oturum açık (ara rapor)'}</div>
            </div>

            <section>
              <h3 className="font-extrabold uppercase border-b border-slate-300 pb-1">Satışlar</h3>
              <Line label="Fiş sayısı" value={f.salesCount} />
              <Line label="Satılan ürün adedi" value={f.itemsSoldCount} />
              <Line label="Toplam indirim" value={money(f.totalDiscountAmount)} />
              <Line label="Toplam satış" value={money(f.totalSalesAmount)} />
              <Line label="İadeler" value={money(f.totalReturnsAmount)} />
              <Line label="Net satış" value={money(f.netSalesAmount)} strong />
              {f.withoutDeviceSalesCount > 0 && (
                <Line label="Yazar kasaya gitmeyen satış" value={`${f.withoutDeviceSalesCount} adet · ${money(f.withoutDeviceSalesAmount)}`} />
              )}
            </section>

            <section>
              <h3 className="font-extrabold uppercase border-b border-slate-300 pb-1">Ödeme türleri</h3>
              <Line label="Nakit" value={money(f.cashSalesAmount)} />
              <Line label="Kart" value={money(f.cardSalesAmount)} />
              <Line label="Havale" value={money(f.transferSalesAmount)} />
              <Line label="Hediye kartı" value={money(f.giftCardSalesAmount)} />
              <Line label="Sadakat puanı" value={money(f.loyaltySalesAmount)} />
              <Line label="Diğer" value={money(f.otherSalesAmount)} />
            </section>

            <section>
              <h3 className="font-extrabold uppercase border-b border-slate-300 pb-1">Kasa nakdi</h3>
              <Line label="Açılış nakdi" value={money(f.openingCash)} />
              <Line label="Nakit satışlar" value={money(f.cashSalesTotal)} />
              <Line label="Nakit iadeler" value={money(f.cashReturnsTotal)} />
              <Line label="Nakit girişleri" value={money(f.cashInTotal)} />
              <Line label="Nakit çıkışları" value={money(f.cashOutTotal)} />
              <Line label="Beklenen nakit" value={money(f.expectedCash)} strong />
              <Line label="Sayılan nakit" value={money(f.countedCash)} />
              <Line label="Fark" value={money(f.difference)} />
            </section>

            {data.cashMovements.length > 0 && (
              <section>
                <h3 className="font-extrabold uppercase border-b border-slate-300 pb-1">Nakit hareketleri</h3>
                {data.cashMovements.map((m: any) => (
                  <Line key={m.id} label={`${MOVEMENT_TYPES[m.type] || m.type}: ${m.reason}`} value={money(m.amount)} />
                ))}
              </section>
            )}

            <p className="text-center text-[11px] text-slate-500 border-t border-dashed border-slate-300 pt-2">{data.disclaimer}</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}

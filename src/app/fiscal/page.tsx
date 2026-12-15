'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FiscalSaleDialog } from '@/components/fiscal/fiscal-sale-dialog';
import { formatZValue } from '@/lib/formatters';
import type { FiscalState } from '@/lib/services/fiscal-service';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';

const BUTTON = 'px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-50';
const INPUT = 'bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100';
const PANEL = 'bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3';
const Z_NO_HINT = 'Z numarasını yalnız rakamla yazın (ör. 1000); nokta ya da virgül kullanmayın.';

export default function FiscalPage() {
  const [registers, setRegisters] = useState<any[]>([]);
  const [unfinished, setUnfinished] = useState<{ sales: FiscalState[]; refunds: any[] }>({ sales: [], refunds: [] });
  const [open, setOpen] = useState<FiscalState | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [serials, setSerials] = useState<Record<string, string>>({});
  const [manual, setManual] = useState<Record<string, Record<string, string>>>({});

  const load = useCallback(async () => {
    const [devices, waiting] = await Promise.all([
      fetch('/api/v1/fiscal/devices').then((r) => r.json()),
      fetch('/api/v1/fiscal/unfinished').then((r) => r.json()),
    ]);
    if (devices.success) setRegisters(devices.data);
    else setMessage({ text: devices.error, ok: false });
    if (waiting.success) setUnfinished(waiting.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (method: string, url: string, body: unknown, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json();
      // A refund that could not be sent says why, such as waiting for the Z report.
      const held = data.success && data.data?.returnId && data.data.message;
      setMessage(
        data.success ? { text: held || done, ok: !held } : { text: data.error || 'İşlem yapılamadı', ok: false }
      );
      await load();
    } catch {
      setMessage({ text: 'Sunucuya ulaşılamadı.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  const saveManualZ = (deviceId: string) => {
    const typed = manual[deviceId] ?? {};
    // A Z number is typed as digits. Read as a number, "1.000" or "1,000" is 1 and would be saved as another
    // day's Z report, so anything but digits is refused.
    const zNo = (typed.zNo ?? '').trim();
    if (!/^\d+$/.test(zNo)) {
      setMessage({ text: `Z no anlaşılmadı. ${Z_NO_HINT}`, ok: false });
      return;
    }
    const total = parseMoneyInput(typed.total ?? '');
    const cash = parseMoneyInput(typed.cash ?? '');
    const card = parseMoneyInput(typed.card ?? '');
    const unreadable = total === null ? 'Satış toplamı' : cash === null ? 'Nakit' : card === null ? 'Kart' : null;
    if (unreadable) {
      setMessage({ text: `${unreadable} anlaşılmadı. ${MONEY_INPUT_HINT}`, ok: false });
      return;
    }
    send('POST', '/api/v1/fiscal/z-report', { deviceId, manual: { zNo: Number(zNo), total, cash, card } }, 'Z raporu kaydedildi ve karşılaştırıldı.');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="p-6 space-y-4 max-w-4xl">
        <div>
          <h1 className="text-xl font-black">Yazar kasa</h1>
          <p className="text-xs text-slate-400">Kasaların yazar kasaları, bekleyen fişler ve gün sonu Z raporu.</p>
        </div>
        {message && (
          <p role="status" className={`text-sm ${message.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
            {message.text}
          </p>
        )}

        {(unfinished.sales.length > 0 || unfinished.refunds.length > 0) && (
          <section className={PANEL}>
            <h2 className="font-bold">Bekleyen işlemler</h2>
            {unfinished.sales.map((sale) => (
              <div key={sale.saleId} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  {sale.saleNumber} · {sale.total.toFixed(2)} ₺
                  {sale.message && <span className="block text-xs text-amber-300">{sale.message}</span>}
                </span>
                <button onClick={() => setOpen(sale)} className={`${BUTTON} bg-sky-600`}>
                  Fişi sonuçlandır
                </button>
              </div>
            ))}
            {unfinished.refunds.map((refund) => (
              <div key={refund.returnId} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  {refund.returnNumber} · kart iadesi {refund.amount.toFixed(2)} ₺
                  {refund.message && <span className="block text-xs text-amber-300">{refund.message}</span>}
                </span>
                <span className="flex gap-2">
                  {(refund.status === 'PENDING' || refund.status === 'FAILED') && (
                    <button
                      disabled={busy}
                      onClick={() => send('POST', `/api/v1/fiscal/refunds/${refund.returnId}`, { action: 'send' }, 'Kart iadesi cihaza gönderildi.')}
                      className={`${BUTTON} bg-sky-600`}
                    >
                      Cihaza gönder
                    </button>
                  )}
                  {refund.status === 'UNKNOWN' && (
                    <button
                      disabled={busy}
                      onClick={() => send('POST', `/api/v1/fiscal/refunds/${refund.returnId}`, { action: 'not-done' }, 'İade yapılmadı olarak kaydedildi; yeniden gönderebilirsiniz.')}
                      className={`${BUTTON} bg-rose-700`}
                    >
                      İade yapılmadı
                    </button>
                  )}
                  {(refund.status === 'UNKNOWN' || refund.status === 'FAILED') && (
                    <button
                      disabled={busy}
                      onClick={() => send('POST', `/api/v1/fiscal/refunds/${refund.returnId}`, { action: 'done' }, 'Kart iadesi kapatıldı.')}
                      className={`${BUTTON} bg-emerald-700`}
                    >
                      İade yapıldı
                    </button>
                  )}
                </span>
              </div>
            ))}
          </section>
        )}

        {registers.map((register) => {
          const device = register.fiscalDevice;
          const serial = serials[register.id] ?? device?.serialNo ?? '';
          return (
            <section key={register.id} className={PANEL}>
              <h2 className="font-bold">
                {register.name} <span className="text-xs text-slate-500">{register.code}</span>
              </h2>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs text-slate-400 flex flex-col gap-1">
                  Mali sicil numarası
                  <input
                    value={serial}
                    onChange={(e) => setSerials({ ...serials, [register.id]: e.target.value })}
                    placeholder="FU00001234"
                    className={INPUT}
                  />
                </label>
                <button
                  disabled={busy || !serial}
                  onClick={() => send('PUT', '/api/v1/fiscal/devices', { registerId: register.id, serialNo: serial, isActive: true }, 'Yazar kasa kaydedildi. Bu kasanın satışları artık mali fişe bağlı.')}
                  className={`${BUTTON} bg-sky-600`}
                >
                  {device?.isActive ? 'Kaydet' : 'Yazar kasaya bağla'}
                </button>
                {device?.isActive && (
                  <button
                    disabled={busy}
                    onClick={() => send('PUT', '/api/v1/fiscal/devices', { registerId: register.id, serialNo: device.serialNo, isActive: false }, 'Yazar kasa bağlantısı kapatıldı.')}
                    className={`${BUTTON} bg-slate-800`}
                  >
                    Bağlantıyı kapat
                  </button>
                )}
              </div>

              {device && (
                <>
                  <h3 className="text-sm font-bold pt-2">Gün sonu</h3>
                  <button
                    disabled={busy}
                    onClick={() => send('POST', '/api/v1/fiscal/z-report', { deviceId: device.id }, 'Z raporu alındı ve karşılaştırıldı.')}
                    className={`${BUTTON} bg-emerald-700`}
                  >
                    Yazar kasadan Z raporu al
                  </button>
                  {[device, ...device.replaced].map((target) => (
                    <details key={target.id}>
                      <summary className="text-xs text-slate-400 cursor-pointer">
                        {target.serialNo === device.serialNo ? 'Z çıktısını elle gir' : `Eski cihazın (${target.serialNo}) Z çıktısını elle gir`}
                      </summary>
                      <div className="flex flex-wrap items-end gap-2 pt-2">
                        {[['zNo', 'Z no'], ['total', 'Satış toplamı (e-Arşiv hariç)'], ['cash', 'Nakit'], ['card', 'Kart']].map(([key, label]) => (
                          <label key={key} className="text-xs text-slate-400 flex flex-col gap-1">
                            {label}
                            <input
                              inputMode="decimal"
                              value={manual[target.id]?.[key] ?? ''}
                              onChange={(e) => setManual({ ...manual, [target.id]: { ...manual[target.id], [key]: e.target.value } })}
                              className={`${INPUT} w-32`}
                            />
                          </label>
                        ))}
                        <button
                          disabled={busy}
                          onClick={() => saveManualZ(target.id)}
                          className={`${BUTTON} bg-sky-600`}
                        >
                          Karşılaştır ve kaydet
                        </button>
                      </div>
                    </details>
                  ))}
                  {device.zReports.map((report: any) => (
                    <div key={report.id} className="text-sm border-t border-slate-800 pt-2">
                      Z {report.zNo}
                      {report.serialNo !== device.serialNo && ` (eski cihaz ${report.serialNo})`} ·{' '}
                      <span className={report.matched ? 'text-emerald-300' : 'text-rose-300'}>
                        {report.matched ? 'tuttu' : 'tutmuyor'}
                      </span>
                      {report.differences.map((d: any) => (
                        <span key={d.field} className="block text-xs text-slate-400">
                          {d.field}: yazar kasa {formatZValue(d.field, d.device)}, depostok {formatZValue(d.field, d.own)}
                        </span>
                      ))}
                    </div>
                  ))}
                </>
              )}
            </section>
          );
        })}

        {open && (
          <FiscalSaleDialog
            state={open}
            onChange={(next) => {
              setOpen(next);
              load();
            }}
            onClose={() => setOpen(null)}
          />
        )}
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { FormError } from '@/components/ui/FormError';
import { PRIMARY } from '@/components/setup/DefinitionForm';
import { api } from '@/lib/client/api';
import type { ImportReport, RowStatus } from '@/lib/import/report';

const STATUS: Record<RowStatus, { label: string; done: string; style: string }> = {
  error: { label: 'Hata', done: 'Hata', style: 'bg-rose-100 text-rose-800' },
  create: { label: 'Yeni', done: 'Eklendi', style: 'bg-emerald-100 text-emerald-800' },
  update: { label: 'Güncellenecek', done: 'Güncellendi', style: 'bg-amber-100 text-amber-800' },
  unchanged: { label: 'Değişmeyecek', done: 'Değişmedi', style: 'bg-slate-100 text-slate-700' },
  skip: { label: 'Atlanacak', done: 'Atlandı', style: 'bg-slate-100 text-slate-500' },
};
const ORDER: RowStatus[] = ['error', 'create', 'update', 'unchanged', 'skip'];
// Thousands of table rows would stall the browser; errors sort first, so none hides below the cut.
const SHOWN = 300;

const KINDS = {
  products: {
    url: '/api/v1/import/products',
    help: 'Her satır bir ürün çeşididir (ürün kodu, beden, renk). Barkod boşsa otomatik verilir. Aynı dosyayı yeniden yüklemek çift kayıt açmaz; değişen fiyat ve adlar güncellenir.',
    templates: 'Boş şablon',
  },
  stock: {
    url: '/api/v1/import/opening-stock',
    help: 'Sayım listesinde kayıtlı ürün çeşitleriniz hazır gelir. Sayılan adedi ve boşsa depo ile raf kodunu yazın. Adedi boş satırlar atlanır. Aynı dosyayı yeniden yüklemek stoğu artırmaz.',
    templates: 'Sayım listesi',
  },
};

function ImportPanel({ kind }: { kind: keyof typeof KINDS }) {
  const { url, help, templates } = KINDS[kind];
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (mode: 'preview' | 'apply') => {
    if (!file) return setError('Bir dosya seçin.');
    setBusy(true);
    setError('');
    const body = new FormData();
    body.set('file', file);
    body.set('mode', mode);
    try {
      setReport(await api<ImportReport>(url, { method: 'POST', body }));
    } catch (e: any) {
      setReport(undefined);
      // A file changed on disk after it was picked can no longer be read by the browser.
      setError(e instanceof TypeError ? 'Dosya gönderilemedi. Dosyayı yeniden seçip tekrar deneyin.' : e.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = report ? [...report.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)) : [];
  const pending = report && !report.applied && report.counts.error === 0 && report.counts.create + report.counts.update > 0;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <p className="text-xs text-slate-600">{help}</p>
        <p className="text-xs font-semibold">
          {templates}:{' '}
          <a className="text-sky-700 hover:underline" href={url}>Excel (.xlsx)</a>
          {' · '}
          <a className="text-sky-700 hover:underline" href={`${url}?format=csv`}>CSV</a>
        </p>
        <label className="block space-y-1">
          <span className="block text-xs font-semibold text-slate-700">Dosya (.xlsx veya .csv, en fazla 5000 satır)</span>
          <input
            type="file"
            accept=".xlsx,.csv,text/csv"
            className="text-xs"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setReport(undefined);
              setError('');
            }}
          />
        </label>
        <FormError message={error} />
        <div className="flex gap-2">
          <button type="button" disabled={!file || busy} onClick={() => send('preview')} className={PRIMARY}>
            {busy ? 'İşleniyor...' : 'Önizle'}
          </button>
          {pending && (
            <button type="button" disabled={busy} onClick={() => send('apply')} className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer">
              İçe Aktar
            </button>
          )}
        </div>
      </div>

      {report && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <p role="status" className="text-sm font-bold text-slate-900">
            {report.applied
              ? 'İçe aktarma tamamlandı.'
              : report.counts.error
                ? 'Hatalı satırlar var; hiçbir kayıt yazılmadı. Dosyayı düzeltip yeniden seçin.'
                : report.counts.create + report.counts.update
                  ? 'Önizleme: henüz hiçbir kayıt yazılmadı.'
                  : 'Aktarılacak yeni bir şey yok.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {ORDER.filter((s) => report.counts[s]).map((s) => (
              <span key={s} className={clsx('px-2 py-1 rounded-lg text-xs font-bold', STATUS[s].style)}>
                {report.applied ? STATUS[s].done : STATUS[s].label}: {report.counts[s]}
              </span>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3">Satır</th>
                  <th className="py-2 pr-3">Kayıt</th>
                  <th className="py-2 pr-3">Durum</th>
                  <th className="py-2">Açıklama</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, SHOWN).map((row) => (
                  <tr key={row.line} className="border-b border-slate-100 align-top">
                    <td className="py-1.5 pr-3 font-mono">{row.line}</td>
                    <td className="py-1.5 pr-3 font-semibold text-slate-800">{row.label}</td>
                    <td className="py-1.5 pr-3">
                      <span className={clsx('px-1.5 py-0.5 rounded font-bold whitespace-nowrap', STATUS[row.status].style)}>
                        {report.applied ? STATUS[row.status].done : STATUS[row.status].label}
                      </span>
                    </td>
                    <td className="py-1.5 text-slate-600">{row.messages.join(' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > SHOWN && <p className="text-xs text-slate-500">İlk {SHOWN} satır gösteriliyor, toplam {rows.length}.</p>}
        </div>
      )}
    </div>
  );
}

export default function ImportPage() {
  const [tab, setTab] = useState<keyof typeof KINDS>('products');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'stock') setTab('stock');
  }, []);

  return (
    <AppShell>
      <PageHeader title="Toplu içe aktarma" subtitle="Ürünleri ve açılış stoğunu dosyadan yükleyin." breadcrumbs={[{ label: 'İçe aktarma' }]} />
      <div className="mb-4">
        <Tabs
          tabs={[
            { id: 'products', label: 'Ürünler' },
            { id: 'stock', label: 'Açılış stoğu' },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as keyof typeof KINDS)}
        />
      </div>
      <ImportPanel key={tab} kind={tab} />
    </AppShell>
  );
}

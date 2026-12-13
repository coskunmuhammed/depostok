'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/lib/client/api';
import { useApi, matchesSearch } from '@/lib/client/use-api';
import { FormError } from '@/components/ui/FormError';
import { STATUS_LABELS } from '@/lib/movement-labels';
import { Plus, Smartphone } from 'lucide-react';
import Link from 'next/link';

interface CountSessionRecord {
  id: string;
  sessionNumber: string;
  warehouseName: string;
  isBlindCount: boolean;
  status: string;
  lineCount: number;
  countedLineCount: number;
  countedTotal: number;
  expectedTotal: number | null;
  differenceTotal: number | null;
  createdByName: string;
  createdAt: string;
}

export default function CountsPage() {
  const { data, error, isLoading, reload } = useApi<any[]>('/api/v1/count-sessions');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const sessions: CountSessionRecord[] = (data || []).map((s) => ({
    ...s,
    warehouseName: s.warehouse.name,
    createdByName: s.createdBy.name,
  }));
  const visible = sessions.filter((s) => matchesSearch(search, s.sessionNumber, s.warehouseName));

  const columns: Column<CountSessionRecord>[] = [
    {
      key: 'sessionNumber',
      header: 'Oturum No',
      accessor: (item) => <span className="font-mono font-bold text-slate-900">{item.sessionNumber}</span>,
      sortable: true,
    },
    {
      key: 'warehouseName',
      header: 'Depo / Bölge',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.warehouseName}</span>,
    },
    {
      key: 'isBlindCount',
      header: 'Kör Sayım',
      accessor: (item) => (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          {item.isBlindCount ? 'Evet (Blind)' : 'Hayır'}
        </span>
      ),
      align: 'center',
    },
    {
      key: 'countedTotal',
      header: 'Sayılan / Beklenen',
      accessor: (item) => (
        <span className="font-bold text-slate-900">
          {item.countedTotal} / {item.expectedTotal ?? '***'}
        </span>
      ),
      align: 'right',
    },
    {
      key: 'differenceTotal',
      header: 'Fark',
      accessor: (item) => <Difference value={item.differenceTotal} />,
      align: 'right',
      sortable: true,
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} label={STATUS_LABELS[item.status]} />,
      align: 'center',
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setOpenId(item.id)}
            className={
              item.status === 'WAITING_APPROVAL'
                ? 'bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-2.5 py-1 rounded-lg shadow-xs cursor-pointer'
                : 'bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-2.5 py-1 rounded-lg cursor-pointer'
            }
          >
            {item.status === 'WAITING_APPROVAL' ? 'Fark İncele & Onayla' : item.status === 'IN_PROGRESS' ? 'Miktar Gir' : 'Görüntüle'}
          </button>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Stok Sayım Oturumları"
        subtitle="Masaüstü sayım takibi, kör sayım (blind count) modu ve sayım farkı onay ekranı."
        breadcrumbs={[{ label: 'Sayım' }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yeni Sayım Başlat</span>
            </button>
            <Link
              href="/mobile/count"
              className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 text-sky-600" />
              <span>Mobil Sayım Ekranı</span>
            </Link>
          </div>
        }
      />

      <FormError message={error} />

      <DataTable
        columns={columns}
        data={visible}
        isLoading={isLoading && !data}
        onSearchChange={setSearch}
        keyExtractor={(item) => item.id}
        exportFileName="didim-sayim-oturumlari"
        searchPlaceholder="Oturum no veya depo arayın (Enter)"
      />

      {isCreateOpen && (
        <NewCountModal
          onClose={() => setIsCreateOpen(false)}
          onCreated={(id) => {
            setIsCreateOpen(false);
            reload();
            setOpenId(id);
          }}
        />
      )}
      {openId && <CountModal sessionId={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </AppShell>
  );
}

function Difference({ value }: { value: number | null }) {
  if (value === null) return <span className="font-semibold text-slate-400">***</span>;
  const color = value < 0 ? 'font-bold text-rose-600' : value > 0 ? 'font-bold text-emerald-600' : 'font-semibold text-slate-500';
  return <span className={color}>{value > 0 ? `+${value}` : value}</span>;
}

function NewCountModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const warehouses = useApi<Array<{ id: string; name: string }>>('/api/v1/warehouses');
  const [warehouseId, setWarehouseId] = useState('');
  const [isBlindCount, setIsBlindCount] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      const session = await api<{ id: string }>('/api/v1/count-sessions', {
        method: 'POST',
        body: JSON.stringify({ warehouseId, isBlindCount, notes: notes.trim() || undefined }),
      });
      onCreated(session.id);
    } catch (err: any) {
      setError(err.message);
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Yeni Sayım Başlat">
      <form onSubmit={submit} className="space-y-3 text-xs">
        <label className="block space-y-1">
          <span className="block font-bold text-slate-700">Depo</span>
          <select required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-semibold">
            <option value="">Depo seçin</option>
            {warehouses.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 font-semibold text-slate-700">
          <input type="checkbox" checked={isBlindCount} onChange={(e) => setIsBlindCount(e.target.checked)} />
          Kör sayım (beklenen miktarlar sayım bitene kadar gizlenir)
        </label>
        <label className="block space-y-1">
          <span className="block font-bold text-slate-700">Not</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
        </label>
        <FormError message={error || warehouses.error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="bg-white border text-slate-700 font-semibold px-3 py-2 rounded-lg">Vazgeç</button>
          <button type="submit" disabled={isSaving} className="bg-slate-900 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50">Sayımı Başlat</button>
        </div>
      </form>
    </Modal>
  );
}

function CountModal({ sessionId, onClose, onChanged }: { sessionId: string; onClose: () => void; onChanged: () => void }) {
  const { data, error, reload } = useApi<any>(`/api/v1/count-sessions/${sessionId}`);
  const [entries, setEntries] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isCounting = data?.status === 'IN_PROGRESS';
  const valueOf = (item: any) => entries[item.id] ?? (item.countedQuantity ?? '').toString();

  const run = async (action: () => Promise<void>) => {
    setIsSaving(true);
    setActionError('');
    setMessage('');
    try {
      await action();
      reload();
      onChanged();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const save = async () => {
    const items = Object.entries(entries)
      .filter(([, value]) => value !== '')
      .map(([id, value]) => ({ id, countedQuantity: Number(value) }));
    if (items.length) {
      await api(`/api/v1/count-sessions/${sessionId}/items`, { method: 'PUT', body: JSON.stringify({ items }) });
    }
  };

  return (
    <Modal isOpen onClose={onClose} maxWidth="2xl" title={`Sayım — ${data?.sessionNumber ?? ''}`}>
      <div className="space-y-4 text-xs">
        <FormError message={error || actionError} />
        {message && <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">{message}</div>}

        {data && data.items.length === 0 && (
          <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl">Sayım başladığında bu depoda stok kaydı yoktu.</div>
        )}

        {data && data.items.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-96">
            <table className="w-full text-left">
              <thead className="bg-slate-100 font-bold uppercase text-slate-700 text-[10px]">
                <tr>
                  <th className="p-2.5">Ürün Varyant</th>
                  <th className="p-2.5">Raf</th>
                  <th className="p-2.5 text-right">Beklenen</th>
                  <th className="p-2.5 text-right">Sayılan</th>
                  <th className="p-2.5 text-right">Fark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {data.items.map((item: any) => (
                  <tr key={item.id}>
                    <td className="p-2.5">
                      {item.productName} ({item.color} - {item.size})
                      <div className="font-mono font-normal text-slate-400">{item.variantSku}</div>
                    </td>
                    <td className="p-2.5 font-mono">{item.locationCode}</td>
                    <td className="p-2.5 text-right">{item.expectedQuantity ?? '***'}</td>
                    <td className="p-2.5 text-right">
                      {isCounting ? (
                        <input
                          type="number"
                          min={0}
                          step={1}
                          aria-label={`${item.variantSku} ${item.locationCode} sayılan`}
                          value={valueOf(item)}
                          onChange={(e) => setEntries({ ...entries, [item.id]: e.target.value })}
                          className="w-20 border border-slate-300 rounded-lg p-1.5 text-right font-bold"
                        />
                      ) : (
                        item.countedQuantity ?? '-'
                      )}
                    </td>
                    <td className="p-2.5 text-right">
                      <Difference
                        value={
                          item.expectedQuantity === null || valueOf(item) === ''
                            ? null
                            : Number(valueOf(item)) - item.expectedQuantity
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t">
          <button type="button" onClick={onClose} className="bg-white border text-slate-700 font-semibold px-3 py-2 rounded-lg">Kapat</button>
          {isCounting && (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => run(async () => { await save(); setMessage('Girilen miktarlar kaydedildi.'); })}
                className="bg-white border border-slate-300 text-slate-800 font-bold px-3 py-2 rounded-lg disabled:opacity-50"
              >
                Kaydet
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => run(async () => {
                  await save();
                  await api(`/api/v1/count-sessions/${sessionId}/complete`, { method: 'POST' });
                  setEntries({});
                })}
                className="bg-slate-900 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50"
              >
                Sayımı Tamamla
              </button>
            </>
          )}
          {data?.status === 'WAITING_APPROVAL' && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => run(async () => {
                await api(`/api/v1/count-sessions/${sessionId}/approve`, { method: 'POST' });
                setMessage('Sayım farkları onaylandı ve stok düzeltildi.');
              })}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-lg disabled:opacity-50"
            >
              Sayım Farklarını Onayla & Düzelt
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

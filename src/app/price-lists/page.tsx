'use client';

import React, { useState } from 'react';
import { Plus, Percent, X } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { FormError } from '@/components/ui/FormError';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { formatCurrency } from '@/lib/formatters';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';

const field = 'w-full mt-1 border border-slate-200 rounded-lg p-2 text-xs';
const primary = 'inline-flex items-center gap-2 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50';
const secondary = 'inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 text-xs font-bold px-4 py-2 rounded-xl';

const PERCENT_INPUT_HINT = 'Yüzdeyi rakamla, ondalığı virgülle yazın (ör. 7,5); binlik ayırıcı kullanmayın.';

const BULK_ACTIONS = [
  ['PERCENT_INCREASE', 'Yüzde artır'],
  ['PERCENT_DECREASE', 'Yüzde indir'],
  ['FIXED_INCREASE', 'Tutar ekle'],
  ['FIXED_DECREASE', 'Tutar düş'],
  ['SET_PRICE', 'Fiyatı eşitle'],
] as const;

function NewListModal({ groups, onClose, onSaved }: { groups: any[]; onClose: () => void; onSaved: () => void }) {
  const balances = useApi<any[]>('/api/v1/stock/balances');
  const variants = Array.from(
    new Map(
      (balances.data || [])
        .filter((b) => !b.variant.product.isDeleted)
        .map((b) => [b.variant.id, `${b.variant.product.name} · ${b.variant.color} / ${b.variant.size} · ${b.variant.variantSku}`])
    )
  );
  const [form, setForm] = useState({ name: '', code: '', customerGroupId: '' });
  const [items, setItems] = useState<{ variantId: string; label: string; price: string }[]>([]);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const priced = items.map((i) => ({ ...i, amount: parseMoneyInput(i.price) }));
    const unreadable = priced.find((i) => i.amount === null);
    if (unreadable) {
      setError(`Liste fiyatı anlaşılmadı: ${unreadable.label}. ${MONEY_INPUT_HINT}`);
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await api('/api/v1/price-lists', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          customerGroupId: form.customerGroupId || undefined,
          items: priced.map((i) => ({ variantId: i.variantId, price: i.amount })),
        }),
      });
      onSaved();
    } catch (err: any) {
      setError(err.message);
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Yeni Fiyat Listesi" maxWidth="xl">
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Liste adı
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Liste kodu
            <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={field} />
          </label>
        </div>
        <label className="block text-xs font-bold text-slate-600">
          Müşteri grubu (isteğe bağlı)
          <select value={form.customerGroupId} onChange={(e) => setForm({ ...form, customerGroupId: e.target.value })} className={field}>
            <option value="">Tüm müşteriler</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold text-slate-600">
          Ürün ekle
          <select
            value=""
            onChange={(e) => {
              const [variantId, label] = variants.find(([id]) => id === e.target.value)!;
              setItems([...items, { variantId, label, price: '' }]);
            }}
            className={field}
          >
            <option value="">Varyant seçin</option>
            {variants
              .filter(([id]) => !items.some((i) => i.variantId === id))
              .map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
          </select>
        </label>
        {items.map((item, idx) => (
          <div key={item.variantId} className="flex items-center gap-2 text-xs">
            <span className="flex-1 font-semibold">{item.label}</span>
            <input
              required
              inputMode="decimal"
              aria-label={`Liste fiyatı ${item.label}`}
              placeholder="Fiyat ₺"
              value={item.price}
              onChange={(e) => setItems(items.map((i, n) => (n === idx ? { ...i, price: e.target.value } : i)))}
              className="w-28 border border-slate-200 rounded-lg p-2 text-right"
            />
            <button type="button" aria-label="Satırı sil" onClick={() => setItems(items.filter((_, n) => n !== idx))} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
        <FormError message={error || balances.error} />
        <div className="flex justify-end">
          <button type="submit" disabled={isSaving} className={primary}>Listeyi Kaydet</button>
        </div>
      </form>
    </Modal>
  );
}

function BulkUpdateModal({ onClose, onSaved }: { onClose: () => void; onSaved: (count: number) => void }) {
  const [action, setAction] = useState<string>('PERCENT_INCREASE');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  // The preview belongs to the action and value it was computed for; changing either drops it.
  const [preview, setPreview] = useState<any>(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const send = async (previewOnly: boolean) => {
    const amount = parseMoneyInput(value);
    if (amount === null) {
      setError(`Değer anlaşılmadı. ${action.startsWith('PERCENT_') ? PERCENT_INPUT_HINT : MONEY_INPUT_HINT}`);
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const result = await api<any>('/api/v1/price-lists/bulk-update', {
        method: 'POST',
        body: JSON.stringify({ action, value: amount, reason, previewOnly }),
      });
      if (previewOnly) setPreview(result);
      else onSaved(result.totalUpdatedVariants);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Toplu Fiyat Güncelleme" maxWidth="xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(!preview);
        }}
        className="space-y-3"
      >
        <p className="text-xs text-slate-500">Tüm aktif varyantların satış fiyatını değiştirir. Yeni fiyatlar kasada hemen geçerli olur.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            İşlem
            <select value={action} onChange={(e) => { setAction(e.target.value); setPreview(null); }} className={field}>
              {BULK_ACTIONS.map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Değer
            <input required inputMode="decimal" value={value} onChange={(e) => { setValue(e.target.value); setPreview(null); }} className={field} />
          </label>
        </div>
        <label className="block text-xs font-bold text-slate-600">
          Gerekçe
          <input required value={reason} onChange={(e) => setReason(e.target.value)} className={field} />
        </label>
        {preview && (
          <div className="border border-slate-200 rounded-lg max-h-56 overflow-y-auto">
            <div className="p-2 text-xs font-bold bg-slate-50">{preview.totalAffectedVariants} varyant değişecek</div>
            {preview.previewItems.map((i: any) => (
              <div key={i.variantId} className="flex justify-between gap-3 p-2 border-t border-slate-100 text-xs">
                <span>{i.productName} · {i.variantSku}</span>
                <span className="whitespace-nowrap">{formatCurrency(i.oldPrice)} → <strong>{formatCurrency(i.newPrice)}</strong></span>
              </div>
            ))}
          </div>
        )}
        <FormError message={error} />
        <div className="flex justify-end">
          <button type="submit" disabled={isSaving} className={primary}>{preview ? 'Fiyatları Güncelle' : 'Önizle'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function PriceListsPage() {
  const lists = useApi<any[]>('/api/v1/price-lists');
  const groups = useApi<any[]>('/api/v1/customer-groups');
  const [modal, setModal] = useState<'new' | 'bulk' | null>(null);
  const [open, setOpen] = useState<any>(null);
  const [notice, setNotice] = useState('');

  const columns: Column<any>[] = [
    {
      key: 'name',
      header: 'Liste',
      accessor: (l) => <button onClick={() => setOpen(l)} className="font-bold text-slate-900 hover:underline">{l.name}</button>,
      sortable: true,
    },
    { key: 'code', header: 'Kod' },
    { key: 'customerGroup', header: 'Müşteri grubu', accessor: (l) => l.customerGroup?.name || 'Tüm müşteriler' },
    { key: 'items', header: 'Ürün sayısı', align: 'right', accessor: (l) => l.items.length },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Fiyat Listeleri"
        subtitle="Müşteri grubuna özel fiyatlar ve toplu fiyat güncelleme"
        actions={
          <>
            <button onClick={() => setModal('bulk')} className={secondary}>
              <Percent className="w-4 h-4" />
              Toplu Güncelle
            </button>
            <button onClick={() => setModal('new')} className={primary}>
              <Plus className="w-4 h-4" />
              Yeni Liste
            </button>
          </>
        }
      />

      <p className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
        Kasada bir müşteri seçilince, müşterinin grubuna bağlı listedeki fiyat satışa uygulanır. «Tüm müşteriler» listeleri kasada henüz uygulanmaz.
      </p>
      {notice && <p role="status" className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">{notice}</p>}
      <FormError message={lists.error} />

      <DataTable columns={columns} data={lists.data || []} keyExtractor={(l) => l.id} isLoading={lists.isLoading} exportFileName="fiyat-listeleri" />

      {modal === 'new' && (
        <NewListModal
          groups={groups.data || []}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            setNotice('Fiyat listesi kaydedildi.');
            lists.reload();
          }}
        />
      )}
      {modal === 'bulk' && (
        <BulkUpdateModal
          onClose={() => setModal(null)}
          onSaved={(count) => {
            setModal(null);
            setNotice(`${count} varyantın satış fiyatı güncellendi.`);
          }}
        />
      )}
      {open && (
        <Drawer isOpen onClose={() => setOpen(null)} title={open.name}>
          {open.items.length === 0 && <p className="text-xs text-slate-500">Bu listede ürün yok.</p>}
          {open.items.map((i: any) => (
            <div key={i.id} className="flex justify-between gap-3 border-b border-slate-100 py-2 text-xs">
              <span>{i.variant.product.name} · {i.variant.variantSku}</span>
              <span className="font-bold whitespace-nowrap">{formatCurrency(Number(i.price))}</span>
            </div>
          ))}
        </Drawer>
      )}
    </AppShell>
  );
}

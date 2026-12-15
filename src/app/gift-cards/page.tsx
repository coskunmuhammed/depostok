'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { FormError } from '@/components/ui/FormError';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';
import { GIFT_CARD_STATUS_LABELS, labelFor } from '@/lib/status-labels';

const TRANSACTIONS: Record<string, string> = { ISSUE: 'Kart verildi', REDEEM: 'Harcama', REFUND: 'İade yüklemesi' };
const field = 'w-full mt-1 border border-slate-200 rounded-lg p-2 text-xs';
const primary = 'inline-flex items-center gap-2 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50';

function CardDrawer({ code, onClose }: { code: string; onClose: () => void }) {
  const card = useApi<any>(`/api/v1/gift-cards?code=${encodeURIComponent(code)}`);
  return (
    <Drawer isOpen onClose={onClose} title={code}>
      <FormError message={card.error} />
      {card.data && (
        <div className="space-y-3">
          <div className="text-2xl font-extrabold text-slate-900">{formatCurrency(Number(card.data.currentBalance))}</div>
          <div className="text-xs text-slate-500">
            İlk bakiye {formatCurrency(Number(card.data.initialBalance))}
            {card.data.expiresAt ? ` · Son kullanım ${formatDate(card.data.expiresAt)}` : ' · Süresiz'}
          </div>
          <h4 className="text-xs font-bold text-slate-600 uppercase">Hareketler</h4>
          {card.data.transactions.map((t: any) => (
            <div key={t.id} className="flex justify-between border-b border-slate-100 py-2 text-xs">
              <span>{TRANSACTIONS[t.type] || t.type} · {formatDate(t.createdAt, true)}</span>
              <span className="font-bold">{formatCurrency(Number(t.amount))}</span>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}

export default function GiftCardsPage() {
  const cards = useApi<any[]>('/api/v1/gift-cards');
  const [customerQuery, setCustomerQuery] = useState('');
  const customers = useApi<any[]>(`/api/v1/customers?q=${encodeURIComponent(customerQuery)}`);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ amount: '', expiresInDays: '', customerId: '' });
  const [issuedCode, setIssuedCode] = useState('');
  const [openCode, setOpenCode] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const issue = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseMoneyInput(form.amount);
    if (amount === null) {
      setError(`Tutar anlaşılmadı. ${MONEY_INPUT_HINT}`);
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const { giftCard } = await api<any>('/api/v1/gift-cards', {
        method: 'POST',
        body: JSON.stringify({
          amount,
          expiresInDays: Number(form.expiresInDays) || undefined,
          customerId: form.customerId || undefined,
        }),
      });
      setIssuedCode(giftCard.code);
      setCreating(false);
      cards.reload();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const columns: Column<any>[] = [
    {
      key: 'code',
      header: 'Kart kodu',
      accessor: (c) => (
        <button onClick={() => setOpenCode(c.code)} className="font-mono font-bold text-slate-900 hover:underline">{c.code}</button>
      ),
    },
    { key: 'customer', header: 'Müşteri', accessor: (c) => (c.customer ? `${c.customer.firstName} ${c.customer.lastName}` : '-') },
    { key: 'initialBalance', header: 'İlk bakiye', align: 'right', accessor: (c) => formatCurrency(Number(c.initialBalance)) },
    { key: 'currentBalance', header: 'Kalan', align: 'right', accessor: (c) => formatCurrency(Number(c.currentBalance)) },
    { key: 'status', header: 'Durum', accessor: (c) => <StatusBadge status={c.status} label={labelFor(GIFT_CARD_STATUS_LABELS, c.status)} size="sm" /> },
    { key: 'createdAt', header: 'Verildiği tarih', accessor: (c) => formatDate(c.createdAt) },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Hediye Kartları"
        subtitle="Kart verin, bakiyeyi ve hareketleri izleyin"
        actions={
          <button
            onClick={() => {
              setForm({ amount: '', expiresInDays: '', customerId: '' });
              setCustomerQuery('');
              setError('');
              setCreating(true);
            }}
            className={primary}
          >
            <Plus className="w-4 h-4" />
            Yeni Hediye Kartı
          </button>
        }
      />

      {issuedCode && (
        <div role="status" className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          Kart oluşturuldu. Müşteriye verilecek kod: <strong className="font-mono select-all">{issuedCode}</strong>
        </div>
      )}
      <FormError message={cards.error} />

      <DataTable columns={columns} data={cards.data || []} keyExtractor={(c) => c.id} isLoading={cards.isLoading} exportFileName="hediye-kartlari" />

      <Modal isOpen={creating} onClose={() => setCreating(false)} title="Yeni Hediye Kartı">
        <form onSubmit={issue} className="space-y-3">
          <label className="block text-xs font-bold text-slate-600">
            Tutar (₺)
            <input required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={field} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Geçerlilik (gün, boşsa süresiz)
            <input type="number" min="1" value={form.expiresInDays} onChange={(e) => setForm({ ...form, expiresInDays: e.target.value })} className={field} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Müşteri ara
            <input
              value={customerQuery}
              onChange={(e) => {
                setCustomerQuery(e.target.value);
                // A choice that is no longer listed must not stay on the card unseen.
                setForm({ ...form, customerId: '' });
              }}
              placeholder="Ad, soyad, telefon veya müşteri kodu"
              className={field}
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Müşteri (isteğe bağlı)
            <select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} className={field}>
              <option value="">Seçilmedi</option>
              {customers.data?.map((c) => (
                <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
              ))}
            </select>
          </label>
          <FormError message={error} />
          <div className="flex justify-end">
            <button type="submit" disabled={isSaving} className={primary}>Kartı Oluştur</button>
          </div>
        </form>
      </Modal>

      {openCode && <CardDrawer code={openCode} onClose={() => setOpenCode('')} />}
    </AppShell>
  );
}

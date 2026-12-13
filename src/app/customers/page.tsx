'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { FormError } from '@/components/ui/FormError';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { formatCurrency, formatDate, formatNumber } from '@/lib/formatters';

const field = 'w-full mt-1 border border-slate-200 rounded-lg p-2 text-xs';
const primary = 'inline-flex items-center gap-2 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50';

function Field({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <label className="block text-xs font-bold text-slate-600">
      {label}
      <input required={required} value={value} onChange={(e) => onChange(e.target.value)} className={field} />
    </label>
  );
}

function CustomerDrawer({ customer, groups, onClose, onChanged }: { customer: any; groups: any[]; onClose: () => void; onChanged: () => void }) {
  const history = useApi<any>(`/api/v1/customers/${customer.id}/history`);
  const loyalty = useApi<any>(`/api/v1/loyalty?customerId=${customer.id}`);
  const [groupId, setGroupId] = useState<string>(customer.customerGroupId || '');
  const [error, setError] = useState('');

  const changeGroup = async (next: string) => {
    setError('');
    try {
      await api(`/api/v1/customers/${customer.id}`, { method: 'PATCH', body: JSON.stringify({ customerGroupId: next || null }) });
      setGroupId(next);
      onChanged();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <Drawer isOpen onClose={onClose} title={`${customer.firstName} ${customer.lastName}`}>
      <div className="space-y-4">
        <div className="text-xs text-slate-500">
          {customer.customerCode} · {customer.phone || 'Telefon yok'} {customer.email ? `· ${customer.email}` : ''}
        </div>
        <label className="block text-xs font-bold text-slate-600">
          Müşteri grubu
          <select value={groupId} onChange={(e) => changeGroup(e.target.value)} className={field}>
            <option value="">Grup yok</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </label>
        <FormError message={error || history.error} />

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Sadakat puanı', loyalty.data ? formatNumber(loyalty.data.pointsBalance) : '-'],
            ['Alışveriş', history.data?.stats.totalSalesCount ?? '-'],
            ['Toplam', history.data ? formatCurrency(history.data.stats.totalSpent) : '-'],
          ].map(([label, value]) => (
            <div key={String(label)} className="border border-slate-200 rounded-lg p-2">
              <div className="text-[11px] text-slate-500">{label}</div>
              <div className="font-extrabold text-slate-900">{value}</div>
            </div>
          ))}
        </div>

        <div>
          <h4 className="text-xs font-bold text-slate-600 uppercase mb-1">Alışveriş geçmişi</h4>
          {history.data?.salesHistory.length === 0 && <p className="text-xs text-slate-500">Henüz alışveriş yok.</p>}
          {history.data?.salesHistory.map((s: any) => (
            <div key={s.id} className="flex justify-between border-b border-slate-100 py-2 text-xs">
              <span>{s.saleNumber} · {formatDate(s.date, true)}</span>
              <span className="font-bold">{formatCurrency(s.finalAmount)}</span>
            </div>
          ))}
        </div>
      </div>
    </Drawer>
  );
}

const emptyCustomer = { firstName: '', lastName: '', phone: '', email: '', customerGroupId: '' };
const emptyGroup = { name: '', code: '' };

export default function CustomersPage() {
  const [tab, setTab] = useState<'customers' | 'groups'>('customers');
  const [query, setQuery] = useState('');
  const customers = useApi<any[]>(`/api/v1/customers?q=${encodeURIComponent(query)}`);
  const groups = useApi<any[]>('/api/v1/customer-groups');
  const [creating, setCreating] = useState(false);
  const [customerForm, setCustomerForm] = useState(emptyCustomer);
  const [groupForm, setGroupForm] = useState(emptyGroup);
  const [selected, setSelected] = useState<any>(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const openCreate = () => {
    setCustomerForm(emptyCustomer);
    setGroupForm(emptyGroup);
    setError('');
    setCreating(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      if (tab === 'customers') {
        await api('/api/v1/customers', { method: 'POST', body: JSON.stringify(customerForm) });
        customers.reload();
      } else {
        await api('/api/v1/customer-groups', { method: 'POST', body: JSON.stringify(groupForm) });
      }
      groups.reload();
      setCreating(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const groupName = (id: string | null) => groups.data?.find((g) => g.id === id)?.name || '-';

  const customerColumns: Column<any>[] = [
    {
      key: 'firstName',
      header: 'Müşteri',
      accessor: (c) => (
        <button onClick={() => setSelected(c)} className="font-bold text-slate-900 hover:underline">
          {c.firstName} {c.lastName}
        </button>
      ),
      sortable: true,
    },
    { key: 'customerCode', header: 'Kod' },
    { key: 'phone', header: 'Telefon', accessor: (c) => c.phone || '-' },
    { key: 'customerGroupId', header: 'Grup', accessor: (c) => groupName(c.customerGroupId) },
  ];
  const groupColumns: Column<any>[] = [
    { key: 'name', header: 'Grup', sortable: true },
    { key: 'code', header: 'Kod' },
    { key: '_count', header: 'Müşteri sayısı', accessor: (g) => g._count.customers, align: 'right' },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Müşteriler"
        subtitle="Müşteri kayıtları, grupları ve alışveriş geçmişi"
        actions={
          <button onClick={openCreate} className={primary}>
            <Plus className="w-4 h-4" />
            {tab === 'customers' ? 'Yeni Müşteri' : 'Yeni Grup'}
          </button>
        }
      />

      <div className="flex gap-2 mb-4">
        {([['customers', 'Müşteriler'], ['groups', 'Müşteri Grupları']] as const).map(([value, label]) => (
          <button
            key={value}
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${tab === value ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <FormError message={customers.error || groups.error} />

      {tab === 'customers' ? (
        <DataTable
          key="customers"
          columns={customerColumns}
          data={customers.data || []}
          keyExtractor={(c) => c.id}
          isLoading={customers.isLoading}
          searchValue={query}
          onSearchChange={setQuery}
          searchPlaceholder="Ad, telefon veya kod (Enter)"
          exportFileName="musteriler"
        />
      ) : (
        <DataTable key="groups" columns={groupColumns} data={groups.data || []} keyExtractor={(g) => g.id} isLoading={groups.isLoading} exportFileName="musteri-gruplari" />
      )}

      <Modal isOpen={creating} onClose={() => setCreating(false)} title={tab === 'customers' ? 'Yeni Müşteri' : 'Yeni Müşteri Grubu'}>
        <form onSubmit={save} className="space-y-3">
          {tab === 'customers' ? (
            <>
              <Field required label="Ad" value={customerForm.firstName} onChange={(v) => setCustomerForm({ ...customerForm, firstName: v })} />
              <Field required label="Soyad" value={customerForm.lastName} onChange={(v) => setCustomerForm({ ...customerForm, lastName: v })} />
              <Field label="Telefon" value={customerForm.phone} onChange={(v) => setCustomerForm({ ...customerForm, phone: v })} />
              <Field label="E-posta" value={customerForm.email} onChange={(v) => setCustomerForm({ ...customerForm, email: v })} />
              <label className="block text-xs font-bold text-slate-600">
                Müşteri grubu
                <select value={customerForm.customerGroupId} onChange={(e) => setCustomerForm({ ...customerForm, customerGroupId: e.target.value })} className={field}>
                  <option value="">Grup yok</option>
                  {groups.data?.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <Field required label="Grup adı" value={groupForm.name} onChange={(v) => setGroupForm({ ...groupForm, name: v })} />
              <Field required label="Grup kodu" value={groupForm.code} onChange={(v) => setGroupForm({ ...groupForm, code: v })} />
            </>
          )}
          <FormError message={error} />
          <div className="flex justify-end">
            <button type="submit" disabled={isSaving} className={primary}>Kaydet</button>
          </div>
        </form>
      </Modal>

      {selected && (
        <CustomerDrawer customer={selected} groups={groups.data || []} onClose={() => setSelected(null)} onChanged={() => { customers.reload(); groups.reload(); }} />
      )}
    </AppShell>
  );
}

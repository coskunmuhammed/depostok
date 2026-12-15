'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs, FormSection, FormField } from '@/components/ui/Tabs';
import { FormError } from '@/components/ui/FormError';
import { OrganizationPanel } from '@/components/setup/OrganizationSections';
import { INPUT, PRIMARY } from '@/components/setup/DefinitionForm';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import type { StoreSettings } from '@/lib/services/store-settings-service';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';
import { Barcode, Building2, Receipt, Warehouse } from 'lucide-react';

function SettingsForm({ tab }: { tab: 'sales' | 'barcode' }) {
  const { data, error } = useApi<StoreSettings>('/api/v1/settings');
  const [form, setForm] = useState<StoreSettings & { threshold: string }>();
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (data) setForm({ ...data, threshold: String(data.cashDifferenceThreshold) });
  }, [data]);

  if (!form) return error ? <FormError message={error} /> : <p className="text-xs text-slate-500">Yükleniyor...</p>;

  const set = (patch: Partial<typeof form>) => {
    setForm({ ...form, ...patch });
    setMessage('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaveError('');
    setMessage('');
    const { threshold, ...settings } = form;
    // Only the sales tab shows the threshold box. The barcode tab sends the stored value back unchanged, so a
    // threshold an earlier, looser reader saved (such as 250.555) cannot refuse a save over a box not on screen.
    const amount = tab === 'sales' ? parseMoneyInput(threshold) : settings.cashDifferenceThreshold;
    if (amount === null) return setSaveError(`Kasa farkı eşiği anlaşılmadı. ${MONEY_INPUT_HINT}`);
    try {
      await api('/api/v1/settings', { method: 'PUT', body: JSON.stringify({ ...settings, cashDifferenceThreshold: amount }) });
      setMessage('Ayarlar kaydedildi.');
    } catch (e: any) {
      setSaveError(e.message);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {tab === 'sales' ? (
        <FormSection title="Kasa ve satış">
          <FormField label="Kasa farkında yönetici onayı eşiği (₺)" hint="Gün sonunda fark bu tutarı aşarsa yönetici onayı istenir.">
            <input aria-label="Kasa farkında yönetici onayı eşiği (₺)" inputMode="decimal" className={INPUT} value={form.threshold} onChange={(e) => set({ threshold: e.target.value })} />
          </FormField>
          <FormField label="Fiş alt yazısı" className="sm:col-span-2" hint="Satış bilgi fişinin altına yazılır.">
            <textarea aria-label="Fiş alt yazısı" className={INPUT} rows={3} maxLength={300} value={form.receiptFooterText} onChange={(e) => set({ receiptFooterText: e.target.value })} />
          </FormField>
        </FormSection>
      ) : (
        <FormSection title="Barkod üretimi" description="Etiket ekranında üretilen yeni barkodlar için.">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={form.gs1Enabled} onChange={(e) => set({ gs1Enabled: e.target.checked })} />
            GS1 firma önekiyle EAN-13 üret
          </label>
          <FormField label="GS1 firma öneki" hint="GS1 Türkiye'den aldığınız rakamlar.">
            <input aria-label="GS1 firma öneki" inputMode="numeric" className={INPUT} value={form.gs1CompanyPrefix} onChange={(e) => set({ gs1CompanyPrefix: e.target.value })} />
          </FormField>
        </FormSection>
      )}
      <FormError message={saveError} />
      <div className="flex items-center gap-3">
        <button type="submit" className={PRIMARY}>Ayarları Kaydet</button>
        {message && <span role="status" className="text-xs font-semibold text-emerald-700">{message}</span>}
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const [tab, setTab] = useState('company');

  return (
    <AppShell>
      <PageHeader
        title="Ayarlar"
        subtitle="Firma, şube, depo, raf, kasa ve satış ayarları."
        breadcrumbs={[{ label: 'Ayarlar' }]}
        actions={
          <div className="flex items-center gap-3 text-xs font-semibold text-sky-700">
            <Link href="/onboarding" className="hover:underline">Kurulum sihirbazı</Link>
            <Link href="/import" className="hover:underline">Toplu içe aktarma</Link>
            <Link href="/users" className="hover:underline">Kullanıcılar ve PIN</Link>
          </div>
        }
      />

      <div className="mb-6">
        <Tabs
          tabs={[
            { id: 'company', label: 'Firma', icon: Building2 },
            { id: 'places', label: 'Şube, Depo ve Kasa', icon: Warehouse },
            { id: 'sales', label: 'Kasa ve Satış', icon: Receipt },
            { id: 'barcode', label: 'Barkod', icon: Barcode },
          ]}
          activeTab={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'company' && <OrganizationPanel sections={['company']} />}
      {tab === 'places' && <OrganizationPanel sections={['branch', 'warehouse', 'location', 'register']} />}
      {(tab === 'sales' || tab === 'barcode') && <SettingsForm key={tab} tab={tab} />}
    </AppShell>
  );
}

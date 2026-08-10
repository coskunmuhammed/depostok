'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { FormSection, FormField } from '@/components/ui/Tabs';
import { 
  Building2, 
  Warehouse, 
  Users, 
  ShieldCheck, 
  Barcode, 
  Printer, 
  Layers, 
  FileCheck, 
  ShoppingCart, 
  Receipt, 
  Bell, 
  Smartphone, 
  Shield, 
  Database, 
  Globe,
  Save
} from 'lucide-react';

export default function SettingsPage() {
  const [activeCategory, setActiveCategory] = useState('company');
  const [companyName, setCompanyName] = useState('Didim Kıyı Export Tekstil San. ve Tic. Ltd. Şti.');
  const [taxOffice, setTaxOffice] = useState('Didim Vergi Dairesi');
  const [taxNo, setTaxNo] = useState('2849182391');

  const handleSave = () => {
    alert('Ayar değişiklikleri kaydedildi ve Audit Log günlüğüne işlendi.');
  };

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Sistem & Platform Ayarları"
        subtitle="Firma, şube, depo, barkod, etiket, güvenlik ve entegrasyon yapılandırmaları."
        breadcrumbs={[{ label: 'Ayarlar' }]}
        actions={
          <button
            onClick={handleSave}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Save className="w-4 h-4 text-emerald-400" />
            <span>Değişiklikleri Kaydet</span>
          </button>
        }
      />

      <div className="mb-6">
        <Tabs
          tabs={[
            { id: 'company', label: 'Firma Bilgileri', icon: Building2 },
            { id: 'warehouse', label: 'Şube & Depolar', icon: Warehouse },
            { id: 'users', label: 'Kullanıcı & Yetkiler', icon: Users },
            { id: 'barcode', label: 'Barkod & Etiket', icon: Barcode },
            { id: 'stock', label: 'Stok & Sayım', icon: Layers },
            { id: 'invoice', label: 'Fatura Eşleştirme', icon: Receipt },
            { id: 'notifications', label: 'Bildirim Tercihleri', icon: Bell },
            { id: 'security', label: 'Güvenlik & Audit Log', icon: Shield },
            { id: 'integrations', label: 'Entegrasyonlar', icon: Globe },
          ]}
          activeTab={activeCategory}
          onChange={setActiveCategory}
        />
      </div>

      {activeCategory === 'company' && (
        <FormSection title="Firma ve Tenant Yapılandırması">
          <FormField label="Firma Ticari Ünvanı" required className="sm:col-span-2">
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full border rounded-lg p-2 text-xs font-semibold"
            />
          </FormField>

          <FormField label="Vergi Dairesi">
            <input
              type="text"
              value={taxOffice}
              onChange={(e) => setTaxOffice(e.target.value)}
              className="w-full border rounded-lg p-2 text-xs font-semibold"
            />
          </FormField>

          <FormField label="Vergi Numarası">
            <input
              type="text"
              value={taxNo}
              onChange={(e) => setTaxNo(e.target.value)}
              className="w-full border rounded-lg p-2 text-xs font-mono font-semibold"
            />
          </FormField>
        </FormSection>
      )}

      {activeCategory !== 'company' && (
        <div className="p-8 text-center text-xs text-slate-500 bg-white border rounded-xl">
          {activeCategory.toUpperCase()} kategorisi için sistem parametreleri yapılandırılmaya hazır.
        </div>
      )}
    </AppShell>
  );
}

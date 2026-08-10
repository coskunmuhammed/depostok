'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { Stepper, StepItem, FormSection, FormField } from '@/components/ui/Tabs';
import { Building2, Warehouse, MapPin, Users, Barcode, Printer, Package, Truck, Smartphone, CheckCircle2, HelpCircle } from 'lucide-react';
import Link from 'next/link';

export default function OnboardingPage() {
  const [currentStep, setCurrentStep] = useState(1);

  const steps: StepItem[] = [
    { id: 1, title: 'Firma Bilgileri' },
    { id: 2, title: 'Şube' },
    { id: 3, title: 'Depo' },
    { id: 4, title: 'Raf / Lokasyon' },
    { id: 5, title: 'Kullanıcılar' },
    { id: 6, title: 'Barkod' },
    { id: 7, title: 'Etiket' },
    { id: 8, title: 'İlk Ürün' },
    { id: 9, title: 'İlk Mal Kabul' },
    { id: 10, title: 'Mobil Kurulum' },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="İlk Kurulum & Onboarding Rehberi"
        subtitle="10 Adımda Didim Kıyı Depo & Stok Platformu Kurulum Sihirbazı"
        breadcrumbs={[{ label: 'Onboarding' }]}
      />

      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
        <Stepper steps={steps} currentStep={currentStep} onStepClick={(s) => setCurrentStep(s)} />

        <div className="p-4 bg-slate-50 border rounded-xl">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            Adım {currentStep}: {steps[currentStep - 1].title}
          </h3>
          <p className="text-xs text-slate-600">
            {currentStep === 1 && 'Firma ticari bilgileri, vergi numarası ve varsayılan para birimi tanımlandı.'}
            {currentStep === 2 && 'Didim Merkez Şube tanımlaması yapıldı.'}
            {currentStep === 3 && 'Didim Ana Depo ve Didim Mağaza lokasyonları tanımlandı.'}
            {currentStep === 4 && 'A, B, C bölgeleri ve koridor-raf kodlamaları (A-01-02-05) hazırlandı.'}
            {currentStep === 5 && 'Depo sorumlusu ve mağaza satış personeli kullanıcıları eklendi.'}
            {currentStep === 6 && 'EAN-13 ve Code128 iç barkod üretici sekansları kalibre edildi.'}
            {currentStep === 7 && '50x30mm termal etiket şablonu yazıcıya tanımlandı.'}
            {currentStep === 8 && 'İlk ürün kartı ve beden-renk varyantları matrise işlendi.'}
            {currentStep === 9 && 'Tedarikçiden gelen ilk irsaliye ile mal kabul gerçekleştirildi.'}
            {currentStep === 10 && 'Android el terminali PWA kısayolu ana ekrana eklendi.'}
          </p>
        </div>

        <div className="flex justify-between pt-2">
          <button
            disabled={currentStep === 1}
            onClick={() => setCurrentStep(currentStep - 1)}
            className="bg-white border text-slate-700 font-semibold text-xs px-4 py-2 rounded-xl disabled:opacity-40"
          >
            ← Önceki Adım
          </button>
          {currentStep < 10 ? (
            <button
              onClick={() => setCurrentStep(currentStep + 1)}
              className="bg-slate-900 text-white font-bold text-xs px-5 py-2 rounded-xl shadow-xs"
            >
              Sonraki Adım →
            </button>
          ) : (
            <Link
              href="/"
              className="bg-emerald-600 text-white font-bold text-xs px-5 py-2 rounded-xl shadow-xs flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Kurulumu Tamamla ve Başla</span>
            </Link>
          )}
        </div>
      </div>
    </AppShell>
  );
}

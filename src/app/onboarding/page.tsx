'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { FormError } from '@/components/ui/FormError';
import { OrganizationPanel, Section } from '@/components/setup/OrganizationSections';
import { PRIMARY } from '@/components/setup/DefinitionForm';
import { useApi } from '@/lib/client/use-api';
import { CheckCircle2, Circle } from 'lucide-react';

interface Progress {
  companies: number;
  branches: number;
  warehouses: number;
  locations: number;
  registers: number;
  users: number;
  pins: number;
  variants: number;
  stocked: number;
}

interface Step {
  title: string;
  done: (p: Progress) => boolean;
  status: (p: Progress) => string;
  section?: Section;
  link?: { href: string; label: string };
  text?: string;
}

const STEPS: Step[] = [
  { title: 'Firma', section: 'company', done: (p) => p.companies > 0, status: (p) => `${p.companies} firma` },
  { title: 'Şube', section: 'branch', done: (p) => p.branches > 0, status: (p) => `${p.branches} şube` },
  { title: 'Depo', section: 'warehouse', done: (p) => p.warehouses > 0, status: (p) => `${p.warehouses} depo` },
  { title: 'Raf', section: 'location', done: (p) => p.locations > 0, status: (p) => `${p.locations} raf` },
  { title: 'Kasa', section: 'register', done: (p) => p.registers > 0, status: (p) => `${p.registers} kasa` },
  {
    title: 'Kullanıcılar ve PIN',
    link: { href: '/users', label: 'Kullanıcılar ekranını aç' },
    text: 'Personeli ekleyin ve indirim gibi onaylar için en az bir yöneticiye PIN atayın.',
    done: (p) => p.pins > 0,
    status: (p) => `${p.users} kullanıcı, ${p.pins} PIN`,
  },
  {
    title: 'Ürünler',
    link: { href: '/import', label: 'Ürünleri içe aktar' },
    text: 'Ürün, beden, renk, barkod ve fiyatları Excel ya da CSV dosyasından yükleyin.',
    done: (p) => p.variants > 0,
    status: (p) => `${p.variants} ürün çeşidi`,
  },
  {
    title: 'Açılış stoğu',
    link: { href: '/import?tab=stock', label: 'Açılış stoğunu gir' },
    text: 'Sayım listesini indirin, adetleri yazın ve dosyayı yükleyin.',
    done: (p) => p.stocked > 0,
    status: (p) => `${p.stocked} raf satırında stok`,
  },
];

export default function OnboardingPage() {
  const { data, error, reload } = useApi<Progress>('/api/v1/onboarding');
  const [chosen, setChosen] = useState<number | null>(null);

  // Opens on the first step still missing, and then stays where the person is.
  useEffect(() => {
    if (data && chosen === null) {
      const first = STEPS.findIndex((s) => !s.done(data));
      setChosen(first < 0 ? 0 : first);
    }
  }, [data, chosen]);

  const index = chosen ?? 0;
  const step = STEPS[index];
  const completed = data ? STEPS.filter((s) => s.done(data)).length : 0;

  return (
    <AppShell>
      <PageHeader
        title="Kurulum sihirbazı"
        subtitle={data ? `${STEPS.length} adımın ${completed} tanesi tamam.` : 'Durum yükleniyor...'}
        breadcrumbs={[{ label: 'Kurulum' }]}
      />
      <FormError message={error} />

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <ol className="bg-white border border-slate-200 rounded-xl p-2 space-y-1 self-start">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <button
                  type="button"
                  aria-current={i === index ? 'step' : undefined}
                  onClick={() => setChosen(i)}
                  className={clsx('w-full flex items-center gap-2 text-left p-2 rounded-lg cursor-pointer', i === index ? 'bg-slate-100' : 'hover:bg-slate-50')}
                >
                  {s.done(data) ? <CheckCircle2 aria-label="tamam" className="w-4 h-4 text-emerald-600 flex-shrink-0" /> : <Circle aria-label="eksik" className="w-4 h-4 text-slate-300 flex-shrink-0" />}
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900">{s.title}</span>
                    <span className="block text-[11px] text-slate-500">{s.status(data)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <div className="lg:col-span-3 space-y-4">
            {step.section ? (
              <OrganizationPanel key={step.section} sections={[step.section]} onChange={reload} />
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs text-slate-700">{step.text}</p>
                <Link href={step.link!.href} className={clsx(PRIMARY, 'inline-block')}>{step.link!.label}</Link>
              </div>
            )}
            <div className="flex justify-between">
              <button type="button" disabled={index === 0} onClick={() => setChosen(index - 1)} className="bg-white border border-slate-200 text-slate-700 font-semibold text-xs px-4 py-2 rounded-lg disabled:opacity-40">
                ← Önceki adım
              </button>
              {index < STEPS.length - 1 ? (
                <button type="button" onClick={() => setChosen(index + 1)} className={PRIMARY}>Sonraki adım →</button>
              ) : (
                <Link href="/" className={PRIMARY}>Genel bakışa git</Link>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

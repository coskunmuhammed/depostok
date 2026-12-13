'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FormError } from '@/components/ui/FormError';
import { INPUT, PRIMARY } from '@/components/setup/DefinitionForm';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';

const FIELDS = [
  { name: 'storeName', label: 'Mağaza adı', type: 'text' },
  { name: 'adminName', label: 'Yöneticinin adı soyadı', type: 'text' },
  { name: 'adminEmail', label: 'Yönetici e-postası', type: 'email' },
  { name: 'adminPassword', label: 'Yönetici şifresi (en az 8 karakter)', type: 'password' },
  { name: 'setupToken', label: 'Kurulum anahtarı (sunucudaki SETUP_TOKEN değeri)', type: 'password' },
] as const;

export default function SetupPage() {
  const router = useRouter();
  const { data, error } = useApi<{ needed: boolean; enabled: boolean }>('/api/setup');
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setSubmitError('');
    try {
      await api('/api/setup', { method: 'POST', body: JSON.stringify(values) });
      // Signed in straight away so the guide opens next.
      const login = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: values.adminEmail, password: values.adminPassword }),
      });
      router.push(login.ok ? '/onboarding' : '/login');
    } catch (e: any) {
      setSubmitError(e.message);
      setIsSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h1 className="text-lg font-bold text-slate-900">İlk kurulum</h1>
        <FormError message={error} />
        {data && !data.needed && (
          <p className="text-xs text-slate-600">
            Kurulum tamamlanmış. <a href="/login" className="font-semibold text-sky-700 hover:underline">Giriş yapın</a>.
          </p>
        )}
        {data?.needed && !data.enabled && (
          <p className="text-xs text-slate-600">
            Kuruluma başlamak için sunucudaki <code>.env</code> dosyasına en az 16 karakterlik bir <code>SETUP_TOKEN</code> yazıp uygulamayı yeniden başlatın.
          </p>
        )}
        {data?.needed && data.enabled && (
          <form onSubmit={submit} className="space-y-3">
            {FIELDS.map((f) => (
              <label key={f.name} className="block space-y-1">
                <span className="block text-xs font-semibold text-slate-700">{f.label}</span>
                <input
                  type={f.type}
                  required
                  autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                  className={INPUT}
                  value={values[f.name] ?? ''}
                  onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                />
              </label>
            ))}
            <FormError message={submitError} />
            <button type="submit" disabled={isSaving} className={PRIMARY}>
              {isSaving ? 'Kuruluyor...' : 'Mağazayı Kur'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

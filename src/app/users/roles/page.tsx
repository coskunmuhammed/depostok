'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { FormError } from '@/components/ui/FormError';
import { PRIMARY } from '@/components/setup/DefinitionForm';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { PERMISSION_LABELS, ROLE_LABELS } from '@/lib/permission-labels';
import type { PermissionCode } from '@/lib/permissions';
import type { RoleSummary } from '@/lib/services/role-service';

const GROUPS = new Map<string, { code: PermissionCode; label: string }[]>();
for (const [code, entry] of Object.entries(PERMISSION_LABELS)) {
  if (!entry) continue;
  const [group, label] = entry;
  GROUPS.set(group, [...(GROUPS.get(group) ?? []), { code: code as PermissionCode, label }]);
}

function RoleForm({ role, onSaved }: { role: RoleSummary; onSaved: () => void }) {
  const [held, setHeld] = useState(() => new Set(role.permissions));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const toggle = (code: string) => {
    const next = new Set(held);
    if (!next.delete(code)) next.add(code);
    setHeld(next);
    setMessage('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      await api(`/api/v1/roles/${role.id}`, { method: 'PUT', body: JSON.stringify({ permissions: [...held] }) });
      setMessage('Kaydedildi. Değişiklik bu roldeki kullanıcılar için hemen geçerli.');
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {[...GROUPS].map(([group, items]) => (
          <fieldset key={group} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <legend className="sr-only">{group}</legend>
            <h2 aria-hidden className="text-xs font-bold text-slate-900 uppercase tracking-wider">{group}</h2>
            {items.map(({ code, label }) => (
              <label key={code} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={held.has(code)} onChange={() => toggle(code)} />
                {label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <FormError message={error} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={isSaving} className={PRIMARY}>Yetkileri Kaydet</button>
        {message && <span role="status" className="text-xs font-semibold text-emerald-700">{message}</span>}
      </div>
    </form>
  );
}

export default function RolesPage() {
  const { data, error, reload } = useApi<RoleSummary[]>('/api/v1/roles');
  const [chosen, setChosen] = useState<string>();
  const order = Object.keys(ROLE_LABELS);
  const roles = (data ?? []).filter((r) => r.name !== 'ADMIN').sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  const role = roles.find((r) => r.id === chosen) ?? roles[0];

  return (
    <AppShell>
      <PageHeader
        title="Rol yetkileri"
        subtitle="Her rolün neler yapabileceğini belirleyin. Yönetici rolü her yetkiye sahiptir ve değiştirilemez."
        breadcrumbs={[{ label: 'Kullanıcılar', href: '/users' }, { label: 'Rol yetkileri' }]}
        actions={<Link href="/users" className="text-xs font-semibold text-sky-700 hover:underline">Kullanıcılara dön</Link>}
      />
      <FormError message={error} />
      {!data && !error && <p className="text-xs text-slate-500">Yükleniyor...</p>}
      {role && (
        <div className="space-y-4">
          <Tabs tabs={roles.map((r) => ({ id: r.id, label: ROLE_LABELS[r.name] ?? r.name }))} activeTab={role.id} onChange={setChosen} />
          <RoleForm key={role.id} role={role} onSaved={reload} />
        </div>
      )}
    </AppShell>
  );
}

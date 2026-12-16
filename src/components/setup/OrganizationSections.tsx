'use client';

// Company, branch, warehouse, shelf and register screens, shared by Settings and the setup guide.
import React, { useState } from 'react';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { FormError } from '@/components/ui/FormError';
import { DefinitionForm, FieldSpec } from './DefinitionForm';
import { SHELF_PURPOSES, isQuarantineLocation, isSaleShelf } from '@/lib/location-kind';

export interface Organization {
  companies: { id: string; name: string; taxOffice: string | null; taxNumber: string | null; phone: string | null; email: string | null; address: string | null }[];
  branches: { id: string; companyId: string; name: string; code: string; address: string | null }[];
  warehouses: { id: string; branchId: string; name: string; code: string; type: string; address: string | null; locations: { id: string; code: string; barcode: string; isQuarantine: boolean; isSellable: boolean; locationPurpose: string }[] }[];
  registers: { id: string; name: string; code: string; warehouseId: string }[];
}

export type Section = 'company' | 'branch' | 'warehouse' | 'location' | 'register';

const TITLES: Record<Section, string> = { company: 'Firma', branch: 'Şubeler', warehouse: 'Depolar', location: 'Raflar', register: 'Kasalar' };

const WAREHOUSE_TYPES = [
  { value: 'MAIN_WAREHOUSE', label: 'Ana depo' },
  { value: 'STORE', label: 'Mağaza' },
  { value: 'OUTLET', label: 'Outlet' },
  { value: 'TRANSIT', label: 'Transit' },
];

const send = (url: string, method: string, body: unknown) => api(url, { method, body: JSON.stringify(body) });

export function useOrganization() {
  return useApi<Organization>('/api/v1/organization');
}

function Records({ items, empty, edit }: { items: { id: string; title: string; detail: string }[]; empty: string; edit?: (id: string) => React.ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!items.length) return <p className="text-xs text-slate-500">{empty}</p>;
  return (
    <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
      {items.map((item) => (
        <li key={item.id} className="p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900">{item.title}</div>
              <div className="text-[11px] text-slate-500">{item.detail}</div>
            </div>
            {edit && (
              <button type="button" className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer" onClick={() => setOpenId(openId === item.id ? null : item.id)}>
                {openId === item.id ? 'Kapat' : 'Düzenle'}
              </button>
            )}
          </div>
          {edit && openId === item.id && edit(item.id)}
        </li>
      ))}
    </ul>
  );
}

const Need = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{children}</p>
);

export function OrganizationSection({ section, data, onChange }: { section: Section; data: Organization; onChange: () => void }) {
  const save = async (url: string, method: string, body: unknown) => {
    await send(url, method, body);
    onChange();
  };
  const warehouseOf = (id: string) => data.warehouses.find((w) => w.id === id);

  if (section === 'company') {
    const fields = (c?: Organization['companies'][number]): FieldSpec[] =>
      ([
        ['name', 'Ticari unvan'],
        ['taxOffice', 'Vergi dairesi'],
        ['taxNumber', 'Vergi numarası'],
        ['phone', 'Telefon'],
        ['email', 'E-posta'],
        ['address', 'Adres'],
      ] as const).map(([name, label]) => ({ name, label, required: name === 'name', initial: c ? c[name] ?? '' : undefined }));
    return data.companies.length ? (
      <div className="space-y-4">
        {data.companies.map((c) => (
          <DefinitionForm key={c.id} title={c.name} fields={fields(c)} submitLabel="Firmayı Kaydet" onSubmit={(v) => save(`/api/v1/companies/${c.id}`, 'PATCH', v)} />
        ))}
      </div>
    ) : (
      <DefinitionForm title="Yeni firma" fields={fields()} submitLabel="Firma Ekle" onSubmit={(v) => save('/api/v1/companies', 'POST', v)} />
    );
  }

  if (section === 'branch') {
    return (
      <div className="space-y-4">
        <Records
          empty="Henüz şube yok."
          items={data.branches.map((b) => ({ id: b.id, title: b.name, detail: [b.code, b.address].filter(Boolean).join(' · ') }))}
          edit={(id) => {
            const b = data.branches.find((x) => x.id === id)!;
            return (
              <DefinitionForm
                title="Şubeyi düzenle"
                fields={[
                  { name: 'name', label: 'Şube adı', required: true, initial: b.name },
                  { name: 'address', label: 'Adres', initial: b.address ?? '' },
                ]}
                submitLabel="Şubeyi Kaydet"
                onSubmit={(v) => save(`/api/v1/branches/${id}`, 'PATCH', v)}
              />
            );
          }}
        />
        {data.companies.length ? (
          <DefinitionForm
            title="Yeni şube"
            fields={[
              { name: 'companyId', label: 'Firma', required: true, options: data.companies.map((c) => ({ value: c.id, label: c.name })) },
              { name: 'name', label: 'Şube adı', required: true },
              { name: 'code', label: 'Şube kodu', required: true, placeholder: 'MERKEZ' },
              { name: 'address', label: 'Adres' },
            ]}
            submitLabel="Şube Ekle"
            onSubmit={(v) => save('/api/v1/branches', 'POST', v)}
          />
        ) : (
          <Need>Şube eklemek için önce firmayı kaydedin.</Need>
        )}
      </div>
    );
  }

  if (section === 'warehouse') {
    return (
      <div className="space-y-4">
        <Records
          empty="Henüz depo yok."
          items={data.warehouses.map((w) => ({
            id: w.id,
            title: w.name,
            detail: [w.code, WAREHOUSE_TYPES.find((t) => t.value === w.type)?.label, data.branches.find((b) => b.id === w.branchId)?.name].filter(Boolean).join(' · '),
          }))}
          edit={(id) => {
            const w = warehouseOf(id)!;
            return (
              <DefinitionForm
                title="Depoyu düzenle"
                fields={[
                  { name: 'name', label: 'Depo adı', required: true, initial: w.name },
                  { name: 'type', label: 'Tür', required: true, options: WAREHOUSE_TYPES, initial: w.type },
                  { name: 'address', label: 'Adres', initial: w.address ?? '' },
                ]}
                submitLabel="Depoyu Kaydet"
                onSubmit={(v) => save(`/api/v1/warehouses/${id}`, 'PATCH', v)}
              />
            );
          }}
        />
        {data.branches.length ? (
          <DefinitionForm
            title="Yeni depo"
            fields={[
              { name: 'branchId', label: 'Şube', required: true, options: data.branches.map((b) => ({ value: b.id, label: b.name })) },
              { name: 'name', label: 'Depo adı', required: true },
              { name: 'code', label: 'Depo kodu', required: true, placeholder: 'MAGAZA' },
              { name: 'type', label: 'Tür', required: true, options: WAREHOUSE_TYPES },
              { name: 'address', label: 'Adres' },
            ]}
            submitLabel="Depo Ekle"
            onSubmit={(v) => save('/api/v1/warehouses', 'POST', v)}
          />
        ) : (
          <Need>Depo eklemek için önce bir şube ekleyin.</Need>
        )}
      </div>
    );
  }

  const warehouseOptions = data.warehouses.map((w) => ({ value: w.id, label: `${w.name} (${w.code})` }));

  if (section === 'location') {
    const locations = data.warehouses.flatMap((w) => w.locations.map((l) => ({ ...l, warehouse: w.name })));
    return (
      <div className="space-y-4">
        <Records
          empty="Henüz raf yok."
          items={locations.map((l) => ({
            id: l.id,
            title: l.code,
            detail: [l.warehouse, `barkod ${l.barcode}`, isQuarantineLocation(l) && 'Karantina (satılamaz)'].filter(Boolean).join(' · '),
          }))}
        />
        {data.warehouses.length ? (
          <DefinitionForm
            title="Yeni raf"
            fields={[
              { name: 'warehouseId', label: 'Depo', required: true, options: warehouseOptions },
              { name: 'zone', label: 'Bölge', required: true, placeholder: 'A' },
              { name: 'aisle', label: 'Koridor', required: true, placeholder: '01' },
              { name: 'rack', label: 'Raf', required: true, placeholder: '01' },
              { name: 'shelf', label: 'Kat', required: true, placeholder: '01' },
              { name: 'bin', label: 'Kutu' },
              { name: 'purpose', label: 'Raf türü', required: true, options: SHELF_PURPOSES, defaultValue: 'GENERAL' },
            ]}
            submitLabel="Raf Ekle"
            onSubmit={(v) => save('/api/location', 'POST', v)}
          />
        ) : (
          <Need>Raf eklemek için önce bir depo ekleyin.</Need>
        )}
      </div>
    );
  }

  const shelves = data.warehouses.flatMap((w) => w.locations.filter(isSaleShelf).map((l) => ({ value: l.id, label: `${w.name} / ${l.code}` })));
  return (
    <div className="space-y-4">
      <Records
        empty="Henüz kasa yok."
        items={data.registers.map((r) => ({ id: r.id, title: r.name, detail: `${r.code} · ${warehouseOf(r.warehouseId)?.name ?? ''}` }))}
        edit={(id) => (
          <DefinitionForm
            title="Kasayı düzenle"
            fields={[{ name: 'name', label: 'Kasa adı', required: true, initial: data.registers.find((r) => r.id === id)!.name }]}
            submitLabel="Kasayı Kaydet"
            onSubmit={(v) => save(`/api/v1/registers/${id}`, 'PATCH', v)}
          />
        )}
      />
      {shelves.length ? (
        <DefinitionForm
          title="Yeni kasa"
          fields={[
            { name: 'defaultLocationId', label: 'Satışın düşeceği raf', required: true, options: shelves },
            { name: 'name', label: 'Kasa adı', required: true, placeholder: 'Kasa 1' },
            { name: 'code', label: 'Kasa kodu', required: true, placeholder: 'KASA-01' },
          ]}
          submitLabel="Kasa Ekle"
          onSubmit={(v) => {
            const warehouse = data.warehouses.find((w) => w.locations.some((l) => l.id === v.defaultLocationId))!;
            return save('/api/v1/registers', 'POST', { ...v, warehouseId: warehouse.id, branchId: warehouse.branchId });
          }}
        />
      ) : (
        <Need>Kasa eklemek için önce satılabilir bir raf ekleyin.</Need>
      )}
    </div>
  );
}

/** The sections above with their data loaded, or the reason it could not be. */
export function OrganizationPanel({ sections, onChange }: { sections: Section[]; onChange?: () => void }) {
  const { data, error, reload } = useOrganization();
  if (!data) return error ? <FormError message={error} /> : <p className="text-xs text-slate-500">Yükleniyor...</p>;
  const changed = () => {
    reload();
    onChange?.();
  };
  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section} className="space-y-3">
          {sections.length > 1 && <h2 className="text-sm font-bold text-slate-900">{TITLES[section]}</h2>}
          <OrganizationSection section={section} data={data} onChange={changed} />
        </section>
      ))}
    </div>
  );
}

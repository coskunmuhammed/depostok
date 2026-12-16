'use client';

import React, { useState } from 'react';
import { FormError } from '@/components/ui/FormError';

export const INPUT = 'w-full text-xs border border-slate-300 rounded-lg p-2 font-semibold text-slate-900 bg-white';
export const PRIMARY =
  'bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50 cursor-pointer';

export interface FieldSpec {
  name: string;
  label: string;
  required?: boolean;
  options?: { value: string; label: string }[];
  placeholder?: string;
  /** An edit form's saved value; a form with one keeps what was saved instead of emptying. */
  initial?: string;
  /** What a create form starts with, and returns to after each save. */
  defaultValue?: string;
}

/** A small create or edit form; the server's refusal is shown where the person is typing. */
export function DefinitionForm({
  title,
  fields,
  submitLabel,
  onSubmit,
}: {
  title: string;
  fields: FieldSpec[];
  submitLabel: string;
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
}) {
  const initialValues = () =>
    Object.fromEntries(fields.map((f) => [f.name, f.initial ?? f.defaultValue ?? (f.options?.length === 1 ? f.options[0].value : '')]));
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const valueOf = (f: FieldSpec) => values[f.name] || (f.options?.length === 1 ? f.options[0].value : '');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setSaved(false);
    try {
      await onSubmit(Object.fromEntries(fields.map((f) => [f.name, valueOf(f)])));
      // An edit form keeps what was saved; a create form empties for the next record.
      if (!fields.some((f) => f.initial !== undefined)) setValues(initialValues());
      setSaved(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} aria-label={title} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {fields.map((f) => (
          <label key={f.name} className="block space-y-1">
            <span className="block text-xs font-semibold text-slate-700">
              {f.label}
              {f.required && <span className="text-rose-500"> *</span>}
            </span>
            {f.options ? (
              <select className={INPUT} required={f.required} value={valueOf(f)} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
                <option value="">Seçin</option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={INPUT}
                required={f.required}
                placeholder={f.placeholder}
                value={valueOf(f)}
                onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
              />
            )}
          </label>
        ))}
      </div>
      <FormError message={error} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={isSaving} className={PRIMARY}>
          {isSaving ? 'Kaydediliyor...' : submitLabel}
        </button>
        {saved && (
          <span role="status" className="text-xs font-semibold text-emerald-700">
            Kaydedildi.
          </span>
        )}
      </div>
    </form>
  );
}

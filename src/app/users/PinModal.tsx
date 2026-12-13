'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { FormError } from '@/components/ui/FormError';
import { INPUT, PRIMARY } from '@/components/setup/DefinitionForm';
import { api } from '@/lib/client/api';

export function PinModal({
  user,
  onClose,
  onSaved,
}: {
  user: { id: string; name: string; hasPin: boolean };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const send = async (init: RequestInit) => {
    setIsSaving(true);
    setError('');
    try {
      await api(`/api/v1/users/${user.id}/pin`, init);
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message);
      setIsSaving(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pin !== again) return setError('İki PIN aynı değil.');
    send({ method: 'PUT', body: JSON.stringify({ pin }) });
  };

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="block space-y-1">
      <span className="block text-xs font-bold text-slate-700">{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="\d{4,8}"
        maxLength={8}
        required
        className={INPUT}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );

  return (
    <Modal isOpen onClose={onClose} title={`${user.name}: yönetici PIN`}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-xs text-slate-600">Kasada onay gereken işlemlerde yazılır. 4-8 rakam.</p>
        {field('Yeni PIN', pin, setPin)}
        {field('Yeni PIN (tekrar)', again, setAgain)}
        <FormError message={error} />
        <div className="flex items-center justify-between gap-2">
          {user.hasPin ? (
            <button type="button" disabled={isSaving} onClick={() => send({ method: 'DELETE' })} className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer">
              PIN&apos;i kaldır
            </button>
          ) : (
            <span />
          )}
          <button type="submit" disabled={isSaving} className={PRIMARY}>PIN&apos;i Kaydet</button>
        </div>
      </form>
    </Modal>
  );
}

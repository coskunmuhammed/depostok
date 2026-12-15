'use client';

import React, { useState } from 'react';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { Modal } from '@/components/ui/Modal';
import { FormError } from '@/components/ui/FormError';
import { parseMoneyInput, MONEY_INPUT_HINT } from '@/lib/utils/currency-parser';

const INPUT = 'w-full text-xs border border-slate-300 rounded-lg p-2 font-semibold';
const PRIMARY = 'bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50';

const splitList = (value: string) => Array.from(new Set(value.split(',').map((v) => v.trim()).filter(Boolean)));

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-bold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

export function generateVariants(productId: string, sizes: string, colors: string) {
  return api('/api/product/generate-variants', {
    method: 'POST',
    body: JSON.stringify({ productId, sizes: splitList(sizes), colors: splitList(colors) }),
  });
}

export function VariantForm({ productId, onDone }: { productId: string; onDone: () => void }) {
  const [sizes, setSizes] = useState('');
  const [colors, setColors] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitList(sizes).length || !splitList(colors).length) {
      setError('En az bir beden ve bir renk girin.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await generateVariants(productId, sizes, colors);
      setSizes('');
      setColors('');
      onDone();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Field label="Yeni bedenler (virgülle)">
          <input className={INPUT} value={sizes} onChange={(e) => setSizes(e.target.value)} placeholder="S, M, L" />
        </Field>
        <Field label="Yeni renkler (virgülle)">
          <input className={INPUT} value={colors} onChange={(e) => setColors(e.target.value)} placeholder="Siyah, Beyaz" />
        </Field>
      </div>
      <FormError message={error} />
      <button type="submit" disabled={isSaving} className={PRIMARY}>Varyant Üret</button>
    </form>
  );
}

const EMPTY = {
  name: '', mainSku: '', brandId: '', categoryId: '', season: '',
  purchasePrice: '', salePrice: '', vatRate: '20', criticalStockLevel: '5', sizes: '', colors: '',
};

export function NewProductModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // Set once the product exists, so a failed variant step is retried without creating it twice.
  const [createdId, setCreatedId] = useState('');
  const brands = useApi<Array<{ id: string; name: string }>>('/api/brand');
  const categories = useApi<Array<{ id: string; name: string }>>('/api/category');

  const bind = (key: keyof typeof EMPTY) => ({
    className: INPUT,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value }),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasSizes = splitList(form.sizes).length > 0;
    const hasColors = splitList(form.colors).length > 0;
    if (hasSizes !== hasColors) {
      setError('Varyant üretmek için hem beden hem renk girin.');
      return;
    }
    const purchasePrice = parseMoneyInput(form.purchasePrice);
    const salePrice = parseMoneyInput(form.salePrice);
    if (purchasePrice === null || salePrice === null) {
      setError(`${purchasePrice === null ? 'Alış' : 'Satış'} fiyatı anlaşılmadı. ${MONEY_INPUT_HINT}`);
      return;
    }
    setIsSaving(true);
    setError('');
    let productId = createdId;
    try {
      if (!productId) {
        const product = await api<{ id: string }>('/api/product', {
          method: 'POST',
          body: JSON.stringify({
            name: form.name.trim(),
            mainSku: form.mainSku.trim(),
            brandId: form.brandId || undefined,
            categoryId: form.categoryId || undefined,
            season: form.season.trim() || undefined,
            purchasePrice,
            salePrice,
            vatRate: Number(form.vatRate),
            criticalStockLevel: Number(form.criticalStockLevel),
          }),
        });
        productId = product.id;
        setCreatedId(productId);
        onSaved();
      }
      if (hasSizes) await generateVariants(productId, form.sizes, form.colors);
      onSaved();
      onClose();
    } catch (err: any) {
      setError(productId ? `Ürün oluşturuldu, varyantlar üretilemedi: ${err.message}` : err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} maxWidth="2xl" title="Yeni Ürün Oluştur">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Ürün adı"><input required {...bind('name')} /></Field>
          <Field label="Stok kodu (SKU)"><input required {...bind('mainSku')} /></Field>
          <Field label="Marka">
            <select {...bind('brandId')}>
              <option value="">Markasız</option>
              {brands.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Kategori">
            <select {...bind('categoryId')}>
              <option value="">Kategorisiz</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Alış fiyatı (TL)"><input required type="text" inputMode="decimal" {...bind('purchasePrice')} /></Field>
          <Field label="Satış fiyatı (TL)"><input required type="text" inputMode="decimal" {...bind('salePrice')} /></Field>
          <Field label="KDV (%)"><input required type="number" min="0" max="100" step="0.01" {...bind('vatRate')} /></Field>
          <Field label="Kritik stok seviyesi"><input required type="number" min="0" step="1" {...bind('criticalStockLevel')} /></Field>
          <Field label="Sezon"><input {...bind('season')} /></Field>
          <div />
          <Field label="Bedenler (virgülle)"><input placeholder="S, M, L" {...bind('sizes')} /></Field>
          <Field label="Renkler (virgülle)"><input placeholder="Siyah, Beyaz" {...bind('colors')} /></Field>
        </div>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="bg-white border border-slate-200 text-slate-700 font-semibold text-xs px-3 py-2 rounded-lg">Vazgeç</button>
          <button type="submit" disabled={isSaving} className={PRIMARY}>Kaydet</button>
        </div>
      </form>
    </Modal>
  );
}

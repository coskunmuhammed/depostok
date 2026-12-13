'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useApi, matchesSearch } from '@/lib/client/use-api';
import { FormError } from '@/components/ui/FormError';
import { MOVEMENT_LABELS, STATUS_LABELS } from '@/lib/movement-labels';
import { AUDIT_ACTION_LABELS, labelFor } from '@/lib/status-labels';
import { NewProductModal, VariantForm } from './ProductForms';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProductAvatar } from '@/components/ui/ProductAvatar';
import { Modal } from '@/components/ui/Modal';
import { Tabs } from '@/components/ui/Tabs';
import { formatCurrency, formatNumber, formatDate } from '@/lib/formatters';
import { 
  Package, 
  Plus, 
  Layers, 
  Barcode, 
  History, 
  ShieldCheck, 
  Eye, 
} from 'lucide-react';

interface ProductListItem {
  id: string;
  name: string;
  mainSku: string;
  brand: string;
  category: string;
  season: string;
  variantCount: number;
  totalStock: number;
  criticalStock: number;
  salePrice: number;
  status: 'ACTIVE' | 'PASSIVE';
  imageUrl?: string;
  variants: ProductVariantRow[];
}

interface ProductVariantRow {
  id: string;
  variantSku: string;
  color: string;
  size: string;
  barcodes: Array<{ id: string; code: string }>;
  stockBalances: Array<{ quantity: number }>;
}

const quantityOf = (v: ProductVariantRow) => v.stockBalances.reduce((sum, b) => sum + b.quantity, 0);

function toListItem(p: any): ProductListItem {
  return {
    id: p.id,
    name: p.name,
    mainSku: p.mainSku,
    brand: p.brand?.name || 'Markasız',
    category: p.category?.name || 'Kategorisiz',
    season: p.season || '-',
    variantCount: p.variants.length,
    totalStock: p.variants.reduce((sum: number, v: ProductVariantRow) => sum + quantityOf(v), 0),
    criticalStock: p.criticalStockLevel,
    salePrice: Number(p.salePrice),
    status: p.status,
    imageUrl: p.mainImageUrl || undefined,
    variants: p.variants,
  };
}

export default function ProductsPage() {
  const { data, error, isLoading, reload } = useApi<any[]>('/api/product');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('variants');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('action') === 'new') setIsCreateOpen(true);
  }, []);

  const products = useMemo(() => (data || []).map(toListItem), [data]);
  const visible = products.filter((p) => matchesSearch(search, p.name, p.mainSku, p.brand, p.category));
  const selectedProduct = products.find((p) => p.id === selectedId) || null;

  const columns: Column<ProductListItem>[] = [
    {
      key: 'name',
      header: 'Ürün Bilgisi',
      accessor: (item) => (
        <div className="flex items-center gap-3">
          <ProductAvatar name={item.name} src={item.imageUrl} size="md" />
          <div>
            <div className="font-bold text-slate-900">{item.name}</div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">{item.mainSku}</div>
          </div>
        </div>
      ),
      sortable: true,
    },
    {
      key: 'category',
      header: 'Kategori / Marka',
      accessor: (item) => (
        <div>
          <div className="text-xs font-semibold text-slate-800">{item.category}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{item.brand} • {item.season}</div>
        </div>
      ),
    },
    {
      key: 'variantCount',
      header: 'Varyant',
      accessor: (item) => (
        <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-xs">
          {item.variantCount} Varyant
        </span>
      ),
      align: 'center',
    },
    {
      key: 'totalStock',
      header: 'Toplam Stok',
      accessor: (item) => (
        <span className={item.totalStock <= item.criticalStock ? 'font-bold text-rose-600' : 'font-bold text-slate-900'}>
          {formatNumber(item.totalStock)}
        </span>
      ),
      align: 'right',
      sortable: true,
    },
    {
      key: 'salePrice',
      header: 'Satış Fiyatı',
      accessor: (item) => <span className="font-bold text-slate-900">{formatCurrency(item.salePrice)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} label={STATUS_LABELS[item.status]} />,
      align: 'center',
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => {
              setSelectedId(item.id);
              setActiveTab('variants');
            }}
            className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Detay</span>
          </button>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Ürün & Varyant Yönetimi"
        subtitle="Ana ürün kartları, beden-renk matrisleri, barkodlar ve fiyat listeleri."
        breadcrumbs={[{ label: 'Ürünler' }]}
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3 py-2 rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Ürün Oluştur</span>
          </button>
        }
      />

      <FormError message={error} />

      <DataTable
        columns={columns}
        data={visible}
        isLoading={isLoading && !data}
        keyExtractor={(item) => item.id}
        onSearchChange={setSearch}
        exportFileName="didim-urun-listesi"
        searchPlaceholder="Ürün adı, SKU, marka veya kategori arayın (Enter)"
      />

      {isCreateOpen && <NewProductModal onClose={() => setIsCreateOpen(false)} onSaved={reload} />}

      {selectedProduct && (
        <Modal
          isOpen
          onClose={() => setSelectedId(null)}
          maxWidth="4xl"
          title={`Ürün Kartı Detayı — ${selectedProduct.name} (${selectedProduct.mainSku})`}
        >
          <div className="space-y-4">
            <Tabs
              tabs={[
                { id: 'general', label: 'Genel Bilgiler', icon: Package },
                { id: 'variants', label: 'Beden-Renk Matrisi', icon: Layers, badge: selectedProduct.variantCount },
                { id: 'barcodes', label: 'Barkodlar', icon: Barcode },
                { id: 'stock', label: 'Stok', icon: Layers },
                { id: 'history', label: 'Hareket Geçmişi', icon: History },
                { id: 'audit', label: 'Denetim Kayıtları', icon: ShieldCheck },
              ]}
              activeTab={activeTab}
              onChange={setActiveTab}
            />

            {activeTab === 'variants' && (
              <div className="space-y-4 pt-2">
                <VariantMatrix variants={selectedProduct.variants} critical={selectedProduct.criticalStock} />
                <VariantForm productId={selectedProduct.id} onDone={reload} />
              </div>
            )}

            {activeTab === 'general' && (
              <div className="grid grid-cols-2 gap-4 text-xs pt-2">
                <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
                  <div><strong>Marka:</strong> {selectedProduct.brand}</div>
                  <div><strong>Kategori:</strong> {selectedProduct.category}</div>
                  <div><strong>Sezon:</strong> {selectedProduct.season}</div>
                </div>
                <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
                  <div><strong>Satış Fiyatı:</strong> {formatCurrency(selectedProduct.salePrice)}</div>
                  <div><strong>Kritik Stok Seviyesi:</strong> {selectedProduct.criticalStock} Adet</div>
                  <div><strong>Durum:</strong> <StatusBadge status={selectedProduct.status} label={STATUS_LABELS[selectedProduct.status]} /></div>
                </div>
              </div>
            )}

            {activeTab === 'barcodes' && (
              <DetailList
                empty="Bu ürünün barkodu yok."
                rows={selectedProduct.variants.flatMap((v) =>
                  v.barcodes.map((b) => ({ key: b.id, main: b.code, side: `${v.color} / ${v.size} · ${v.variantSku}` }))
                )}
              />
            )}

            {(activeTab === 'stock' || activeTab === 'history' || activeTab === 'audit') && (
              <ProductDetailTab key={activeTab} productId={selectedProduct.id} tab={activeTab} />
            )}
          </div>
        </Modal>
      )}
    </AppShell>
  );
}

function VariantMatrix({ variants, critical }: { variants: ProductVariantRow[]; critical: number }) {
  if (!variants.length) {
    return <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">Bu üründe henüz varyant yok.</div>;
  }
  const sizes = Array.from(new Set(variants.map((v) => v.size)));
  const colors = Array.from(new Set(variants.map((v) => v.color)));

  return (
    <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs">
      <table className="w-full text-center text-xs border-collapse">
        <thead>
          <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider">
            <th className="p-3 text-left">Renk / Beden</th>
            {sizes.map((size) => <th key={size} className="p-3">{size}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 font-semibold text-slate-800">
          {colors.map((color) => (
            <tr key={color} className="hover:bg-slate-50">
              <td className="p-3 text-left font-bold bg-slate-50 border-r border-slate-200">{color}</td>
              {sizes.map((size) => {
                const variant = variants.find((v) => v.size === size && v.color === color);
                if (!variant) return <td key={size} className="p-3 text-slate-300">-</td>;
                const qty = quantityOf(variant);
                return (
                  <td key={size} className="p-3 border-r border-slate-100">
                    <div className={qty <= critical ? 'font-bold text-rose-600' : 'font-bold text-slate-900'}>{qty} Adet</div>
                    <div className="text-[10px] text-slate-400 font-mono">{variant.barcodes[0]?.code || '-'}</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DetailList({ rows, empty }: { rows: Array<{ key: string; main: string; side: string }>; empty: string }) {
  if (!rows.length) return <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">{empty}</div>;
  return (
    <ul className="divide-y divide-slate-100 text-xs max-h-80 overflow-y-auto">
      {rows.map((row) => (
        <li key={row.key} className="py-2 flex justify-between gap-3">
          <span className="font-bold text-slate-900">{row.main}</span>
          <span className="text-slate-500 text-right">{row.side}</span>
        </li>
      ))}
    </ul>
  );
}

function ProductDetailTab({ productId, tab }: { productId: string; tab: 'stock' | 'history' | 'audit' }) {
  const { data, error, isLoading } = useApi<any>(`/api/v1/products/${productId}/details?tab=${tab}`);
  if (error) return <FormError message={error} />;
  if (isLoading || !data) return <div className="p-8 text-center text-xs text-slate-400">Yükleniyor...</div>;

  if (tab === 'stock') {
    return (
      <DetailList
        empty="Bu ürünün stok kaydı yok."
        rows={data.balances.map((b: any) => ({
          key: b.id,
          main: `${b.variant.color} / ${b.variant.size}: ${b.quantity} Adet`,
          side: `${b.location.warehouse.name} · ${b.location.code}`,
        }))}
      />
    );
  }
  if (tab === 'history') {
    return (
      <DetailList
        empty="Bu ürün için henüz stok hareketi yok."
        rows={data.movements.map((m: any) => ({
          key: m.id,
          main: `${MOVEMENT_LABELS[m.movement.type] || m.movement.type} · ${m.quantity} Adet (${m.variant.color} / ${m.variant.size})`,
          side: `${formatDate(m.movement.createdAt, true)} · ${m.movement.createdBy?.name || '-'}`,
        }))}
      />
    );
  }
  return (
    <DetailList
      empty="Bu ürün için denetim kaydı yok."
      rows={data.auditLogs.map((a: any) => ({
        key: a.id,
        main: labelFor(AUDIT_ACTION_LABELS, a.action),
        side: `${formatDate(a.createdAt, true)} · ${a.user?.name || '-'}`,
      }))}
    />
  );
}

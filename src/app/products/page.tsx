'use client';

import React, { useState } from 'react';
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
  Tag, 
  History, 
  FileText, 
  ShieldCheck, 
  Printer, 
  Eye, 
  Edit3,
  X
} from 'lucide-react';
import Link from 'next/link';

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
  updatedAt: Date | string;
  imageUrl?: string;
}

const SAMPLE_PRODUCTS: ProductListItem[] = [
  {
    id: 'prd-1',
    name: 'Slim Fit Pamuk Polo Tişört',
    mainSku: 'TSH-POLO-01',
    brand: 'Didim Basics',
    category: 'Erkek Giyim / Tişört',
    season: '2026 Yaz',
    variantCount: 8,
    totalStock: 142,
    criticalStock: 5,
    salePrice: 450.00,
    status: 'ACTIVE',
    updatedAt: '2026-07-26T15:30:00',
  },
  {
    id: 'prd-2',
    name: 'Oversize Keten Desenli Elbise',
    mainSku: 'DRS-LIN-02',
    brand: 'Didim Collection',
    category: 'Kadın Giyim / Elbise',
    season: '2026 Yaz',
    variantCount: 4,
    totalStock: 68,
    criticalStock: 5,
    salePrice: 1250.00,
    status: 'ACTIVE',
    updatedAt: '2026-07-25T11:20:00',
  },
  {
    id: 'prd-3',
    name: 'Regular Fit Denim Chino Pantolon',
    mainSku: 'PNT-CHIN-05',
    brand: 'Didim Denim',
    category: 'Erkek Giyim / Pantolon',
    season: 'Dört Mevsim',
    variantCount: 12,
    totalStock: 8,
    criticalStock: 10,
    salePrice: 890.00,
    status: 'ACTIVE',
    updatedAt: '2026-07-24T18:00:00',
  },
];

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductListItem[]>(SAMPLE_PRODUCTS);
  const [selectedProduct, setSelectedProduct] = useState<ProductListItem | null>(null);
  const [activeTab, setActiveTab] = useState('variants');
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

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
      accessor: (item) => <StatusBadge status={item.status} />,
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
              setSelectedProduct(item);
              setIsDetailModalOpen(true);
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
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Ürün & Varyant Yönetimi"
        subtitle="Ana ürün kartları, beden-renk matrisleri, barkodlar ve fiyat listeleri."
        breadcrumbs={[{ label: 'Ürünler' }]}
        actions={
          <button
            type="button"
            onClick={() => alert('Yeni Ürün Tanımlama Sihirbazı Açılıyor')}
            className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3 py-2 rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Ürün Oluştur</span>
          </button>
        }
      />

      <DataTable
        columns={columns}
        data={products}
        keyExtractor={(item) => item.id}
        totalCount={products.length}
        exportFileName="didim-urun-listesi"
        searchPlaceholder="Ürün adı, SKU, marka veya kategori arayın..."
      />

      {/* Product Detail Modal with Color-Size Matrix (Section 7) */}
      {selectedProduct && (
        <Modal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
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
                { id: 'labels', label: 'Etiketler', icon: Printer },
                { id: 'purchases', label: 'Satın Alma Geçmişi', icon: FileText },
                { id: 'invoices', label: 'Faturalar', icon: FileText },
                { id: 'audit', label: 'Audit Log', icon: ShieldCheck },
              ]}
              activeTab={activeTab}
              onChange={setActiveTab}
            />

            {/* Tab: Beden-Renk Matrisi (Section 7 Matrix Table) */}
            {activeTab === 'variants' && (
              <div className="space-y-4 pt-2">
                <div className="text-xs font-semibold text-slate-600">
                  Stok miktarı ve hızlı işlemler için beden/renk matris tablosu:
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider">
                        <th className="p-3 text-left">Renk / Beden</th>
                        <th className="p-3">S</th>
                        <th className="p-3">M</th>
                        <th className="p-3">L</th>
                        <th className="p-3">XL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-semibold text-slate-800">
                      <tr className="hover:bg-slate-50">
                        <td className="p-3 text-left font-bold bg-slate-50 border-r border-slate-200">
                          Siyah
                        </td>
                        <td className="p-3 border-r border-slate-100">
                          <div className="font-bold text-slate-900">4 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100101</div>
                        </td>
                        <td className="p-3 border-r border-slate-100 bg-amber-50/60">
                          <div className="font-bold text-rose-600">2 Adet (Kritik)</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100102</div>
                        </td>
                        <td className="p-3 border-r border-slate-100">
                          <div className="font-bold text-slate-900">14 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100103</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-400">0 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100104</div>
                        </td>
                      </tr>

                      <tr className="hover:bg-slate-50">
                        <td className="p-3 text-left font-bold bg-slate-50 border-r border-slate-200">
                          Beyaz
                        </td>
                        <td className="p-3 border-r border-slate-100">
                          <div className="font-bold text-slate-900">12 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100105</div>
                        </td>
                        <td className="p-3 border-r border-slate-100">
                          <div className="font-bold text-slate-900">18 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100106</div>
                        </td>
                        <td className="p-3 border-r border-slate-100">
                          <div className="font-bold text-slate-900">42 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100107</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">8 Adet</div>
                          <div className="text-[10px] text-slate-400 font-mono">868000100108</div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab: Genel Bilgiler */}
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
                  <div><strong>Durum:</strong> {selectedProduct.status}</div>
                </div>
              </div>
            )}

            {/* Default content for other tabs */}
            {activeTab !== 'variants' && activeTab !== 'general' && (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
                {activeTab.toUpperCase()} verileri listeleniyor...
              </div>
            )}
          </div>
        </Modal>
      )}
    </AppShell>
  );
}

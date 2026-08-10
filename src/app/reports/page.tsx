'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Tabs } from '@/components/ui/Tabs';
import { formatCurrency, formatNumber } from '@/lib/formatters';
import { 
  BarChart3, 
  FileText, 
  FileSpreadsheet, 
  Download, 
  Calendar, 
  Building2, 
  Filter, 
  TrendingUp, 
  DollarSign, 
  ShieldAlert, 
  RefreshCw,
  Zap
} from 'lucide-react';

interface ValuationItem {
  id: string;
  productName: string;
  variantSku: string;
  color: string;
  size: string;
  quantity: number;
  avgCost: number;
  totalCostValue: number;
  salePrice: number;
  potentialSaleValue: number;
  grossMarginPct: number;
}

const SAMPLE_VALUATION_DATA: ValuationItem[] = [
  {
    id: 'val-1',
    productName: 'Slim Fit Pamuk Polo Tişört',
    variantSku: 'TSH-POLO-01-BLK-M',
    color: 'Siyah',
    size: 'M',
    quantity: 140,
    avgCost: 180.00,
    totalCostValue: 25200.00,
    salePrice: 450.00,
    potentialSaleValue: 63000.00,
    grossMarginPct: 60.00,
  },
  {
    id: 'val-2',
    productName: 'Oversize Keten Desenli Elbise',
    variantSku: 'DRS-LIN-02-BEI-S',
    color: 'Bej',
    size: 'S',
    quantity: 68,
    avgCost: 480.00,
    totalCostValue: 32640.00,
    salePrice: 1250.00,
    potentialSaleValue: 85000.00,
    grossMarginPct: 61.60,
  },
  {
    id: 'val-3',
    productName: 'Regular Fit Denim Chino Pantolon',
    variantSku: 'PNT-CHIN-05-NVY-32',
    color: 'Lacivert',
    size: '32',
    quantity: 45,
    avgCost: 350.00,
    totalCostValue: 15750.00,
    salePrice: 890.00,
    potentialSaleValue: 40050.00,
    grossMarginPct: 60.67,
  },
];

export default function ReportsPage() {
  const [activeCategory, setActiveCategory] = useState('stock');
  const [valuationMethod, setValuationMethod] = useState<'AVG' | 'LAST'>('AVG');
  const [data, setData] = useState<ValuationItem[]>(SAMPLE_VALUATION_DATA);

  const totalCost = data.reduce((acc, i) => acc + i.totalCostValue, 0);
  const totalPotentialValue = data.reduce((acc, i) => acc + i.potentialSaleValue, 0);
  const overallMargin = totalPotentialValue > 0 ? ((totalPotentialValue - totalCost) / totalPotentialValue) * 100 : 0;

  const columns: Column<ValuationItem>[] = [
    {
      key: 'productName',
      header: 'Ürün & Varyant',
      accessor: (item) => (
        <div>
          <div className="font-bold text-slate-900">{item.productName}</div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
            {item.variantSku} ({item.color} / {item.size})
          </div>
        </div>
      ),
      sortable: true,
    },
    {
      key: 'quantity',
      header: 'Miktar',
      accessor: (item) => <span className="font-bold text-slate-900">{formatNumber(item.quantity)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'avgCost',
      header: valuationMethod === 'AVG' ? 'Ortalama Maliyet' : 'Son Alış Maliyeti',
      accessor: (item) => <span className="font-semibold text-slate-700">{formatCurrency(item.avgCost)}</span>,
      align: 'right',
    },
    {
      key: 'totalCostValue',
      header: 'Toplam Stok Maliyeti',
      accessor: (item) => <span className="font-bold text-emerald-700">{formatCurrency(item.totalCostValue)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'salePrice',
      header: 'Satış Fiyatı',
      accessor: (item) => <span className="font-semibold text-slate-700">{formatCurrency(item.salePrice)}</span>,
      align: 'right',
    },
    {
      key: 'potentialSaleValue',
      header: 'Potansiyel Satış Değeri',
      accessor: (item) => <span className="font-bold text-slate-900">{formatCurrency(item.potentialSaleValue)}</span>,
      align: 'right',
      sortable: true,
    },
    {
      key: 'grossMarginPct',
      header: 'Tahmini Brüt Marj',
      accessor: (item) => (
        <span className="font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded text-xs">
          %{item.grossMarginPct.toFixed(1)}
        </span>
      ),
      align: 'right',
      sortable: true,
    },
  ];

  const handleGeneratePdf = () => {
    alert('Rapor PDF çıktısı arka plan işi (background job) olarak başlatıldı. Tamamlandığında bildirim gönderilecek.');
  };

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Raporlama & Stok Değerleme Merkezi"
        subtitle="Stok değerleme, maliyet analizi, hareket raporları, tedarikçi performansı ve Excel/PDF aktarımı."
        breadcrumbs={[{ label: 'Raporlar' }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={handleGeneratePdf}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4 text-sky-400" />
              <span>Arka Planda PDF Üret</span>
            </button>
          </div>
        }
      />

      {/* Report Categories Navigation Tabs (Section 13) */}
      <div className="mb-6">
        <Tabs
          tabs={[
            { id: 'stock', label: 'Stok & Değerleme Raporları', icon: BarChart3 },
            { id: 'movements', label: 'Stok Hareket Raporları', icon: RefreshCw },
            { id: 'purchase', label: 'Satın Alma Raporları', icon: FileText },
            { id: 'performance', label: 'Performans & Analiz', icon: TrendingUp },
          ]}
          activeTab={activeCategory}
          onChange={setActiveCategory}
        />
      </div>

      {/* Stock Valuation Summary Banner (Section 14) */}
      {activeCategory === 'stock' && (
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 text-white p-5 rounded-2xl shadow-lg mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
              <DollarSign className="w-4 h-4" /> Stok Değerleme Özeti (Decimal Precision Engine)
            </div>
            <div className="text-2xl font-black">{formatCurrency(totalCost)} (Maliyet)</div>
            <div className="text-xs text-slate-300">
              Potansiyel Perakende Satış Değeri: <strong className="text-white">{formatCurrency(totalPotentialValue)}</strong> • Tahmini Ort. Marj: <strong className="text-emerald-400">%{overallMargin.toFixed(1)}</strong>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-1 flex items-center text-xs">
              <button
                onClick={() => setValuationMethod('AVG')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${valuationMethod === 'AVG' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}
              >
                Ortalama Maliyet
              </button>
              <button
                onClick={() => setValuationMethod('LAST')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${valuationMethod === 'LAST' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}
              >
                Son Alış Maliyeti
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Report Data Table */}
      <DataTable
        columns={columns}
        data={data}
        keyExtractor={(item) => item.id}
        totalCount={data.length}
        exportFileName={`didim-stok-degerleme-raporu-${activeCategory}`}
        searchPlaceholder="Rapor kalemlerinde ara..."
      />
    </AppShell>
  );
}

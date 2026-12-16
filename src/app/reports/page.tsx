'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Tabs } from '@/components/ui/Tabs';
import { MetricCard } from '@/components/ui/MetricCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormError } from '@/components/ui/FormError';
import { useApi, matchesSearch } from '@/lib/client/use-api';
import { MOVEMENT_LABELS, STATUS_LABELS } from '@/lib/movement-labels';
import { formatCurrency, formatNumber, formatDate } from '@/lib/formatters';
import { BarChart3, FileText, Download, Printer, TrendingUp, DollarSign, RefreshCw, ShoppingCart, Package } from 'lucide-react';

const money = (header: string, key: string): Column<any> => ({
  key,
  header,
  accessor: (item) => <span className="font-semibold text-slate-800">{formatCurrency(item[key])}</span>,
  align: 'right',
  sortable: true,
});

const text = (header: string, key: string): Column<any> => ({ key, header, sortable: true });

const amount = (header: string, key: string): Column<any> => ({
  key,
  header,
  accessor: (item) => <span className="font-bold text-slate-900">{formatNumber(item[key])}</span>,
  align: 'right',
  sortable: true,
});

/** One row per variant, priced the way the dashboard and the server's CSV export price it. */
function valuationRows(balances: any[]) {
  const rows = new Map<string, any>();
  for (const b of balances) {
    const { variant } = b;
    if (variant.product.isDeleted) continue;
    const row = rows.get(variant.id) || {
      id: variant.id,
      productName: variant.product.name,
      variantSku: variant.variantSku,
      variant: `${variant.color} / ${variant.size}`,
      quantity: 0,
      unitCost: Number(variant.costPrice || variant.product.purchasePrice || 0),
      salePrice: Number(variant.salePrice || variant.product.salePrice || 0),
    };
    row.quantity += b.quantity;
    rows.set(variant.id, row);
  }
  return Array.from(rows.values()).map((row) => {
    const totalCostValue = row.quantity * row.unitCost;
    const potentialSaleValue = row.quantity * row.salePrice;
    const margin = potentialSaleValue > 0 ? ((potentialSaleValue - totalCostValue) / potentialSaleValue) * 100 : 0;
    return { ...row, totalCostValue, potentialSaleValue, grossMarginPct: Number(margin.toFixed(1)) };
  });
}

const VALUATION_COLUMNS: Column<any>[] = [
  text('Ürün', 'productName'),
  text('Varyant SKU', 'variantSku'),
  text('Renk / Beden', 'variant'),
  amount('Miktar', 'quantity'),
  money('Alış Maliyeti', 'unitCost'),
  money('Toplam Stok Maliyeti', 'totalCostValue'),
  money('Satış Fiyatı', 'salePrice'),
  money('Potansiyel Satış Değeri', 'potentialSaleValue'),
  { ...amount('Tahmini Brüt Marj (%)', 'grossMarginPct') },
];

// Without COST_VIEW the server leaves the cost fields out, so these would read 0 ₺ and a 100% margin.
const COST_COLUMN_KEYS = ['unitCost', 'totalCostValue', 'grossMarginPct'];
const SALE_VALUE_COLUMNS = VALUATION_COLUMNS.filter((column) => !COST_COLUMN_KEYS.includes(column.key));

/** Whether the signed-in user may see purchase and cost prices; undefined until the server has answered. */
function useCanViewCost() {
  const [canViewCost, setCanViewCost] = useState<boolean>();
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then(({ user }) => setCanViewCost(user.roles.includes('ADMIN') || user.permissions.includes('COST_VIEW')))
      .catch(() => setError('Yetkileriniz okunamadı. Sayfayı yenileyin.'));
  }, []);
  return { canViewCost, error };
}

const MOVEMENT_COLUMNS: Column<any>[] = [
  text('Tarih', 'date'),
  text('Hareket No', 'movementNumber'),
  text('İşlem', 'type'),
  text('Belge No', 'documentNo'),
  amount('Toplam Adet', 'quantity'),
  text('Kullanıcı', 'user'),
];

const PURCHASE_COLUMNS: Column<any>[] = [
  text('Sipariş No', 'orderNumber'),
  text('Tedarikçi', 'supplier'),
  text('Durum', 'status'),
  text('Tarih', 'date'),
  amount('Sipariş Adedi', 'ordered'),
  amount('Teslim Alınan', 'received'),
  money('Toplam Tutar', 'total'),
];

function ReportTable({ report, columns, toRows, fileName, empty }: {
  report: ReturnType<typeof useApi<any[]>>;
  columns: Column<any>[];
  toRows: (data: any[]) => any[];
  fileName: string;
  empty: string;
}) {
  const { data, error, isLoading } = report;
  const [search, setSearch] = useState('');
  const rows = toRows(data || []);
  const visible = rows.filter((row) => matchesSearch(search, ...Object.values(row).map(String)));

  if (error) return <FormError message={error} />;
  if (data && rows.length === 0) return <EmptyState title={empty} description="Kayıt oluştukça burada listelenecek." />;
  return (
    <DataTable
      columns={columns}
      data={visible}
      isLoading={isLoading && !data}
      onSearchChange={setSearch}
      keyExtractor={(item) => item.id}
      exportFileName={fileName}
      searchPlaceholder="Rapor kalemlerinde ara (Enter)"
    />
  );
}

function RemoteReportTable({ url, ...props }: Omit<React.ComponentProps<typeof ReportTable>, 'report'> & { url: string }) {
  return <ReportTable report={useApi<any[]>(url)} {...props} />;
}

function ValuationReport() {
  const report = useApi<any[]>('/api/v1/stock/balances');
  const access = useCanViewCost();
  const rows = valuationRows(report.data || []);
  const totalCost = rows.reduce((sum, r) => sum + r.totalCostValue, 0);
  const totalSale = rows.reduce((sum, r) => sum + r.potentialSaleValue, 0);
  const margin = totalSale > 0 ? ((totalSale - totalCost) / totalSale) * 100 : 0;

  if (access.error) return <FormError message={access.error} />;
  if (access.canViewCost === undefined) return <div className="p-8 text-center text-xs text-slate-400">Yükleniyor...</div>;

  return (
    <div className="space-y-6">
      {rows.length > 0 && (
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 text-white p-5 rounded-2xl shadow-lg space-y-1">
          <div className="text-xs font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
            <DollarSign className="w-4 h-4" /> Stok Değerleme Özeti
          </div>
          {access.canViewCost ? (
            <>
              <div className="text-2xl font-black">{formatCurrency(totalCost)} (Maliyet)</div>
              <div className="text-xs text-slate-300">
                Potansiyel Perakende Satış Değeri: <strong className="text-white">{formatCurrency(totalSale)}</strong> • Tahmini Ort. Marj: <strong className="text-emerald-400">%{margin.toFixed(1)}</strong>
              </div>
            </>
          ) : (
            <>
              <div className="text-2xl font-black">{formatCurrency(totalSale)} (Potansiyel Satış Değeri)</div>
              <div className="text-xs text-slate-300">Alış maliyeti, stok maliyeti ve marj yalnızca &quot;Maliyet görme&quot; yetkisi olan kullanıcıya görünür.</div>
            </>
          )}
        </div>
      )}
      <ReportTable
        report={report}
        columns={access.canViewCost ? VALUATION_COLUMNS : SALE_VALUE_COLUMNS}
        toRows={valuationRows}
        fileName="didim-stok-degerleme-raporu"
        empty="Henüz stok yok"
      />
    </div>
  );
}

const movementRows = (movements: any[]) =>
  movements.map((m) => ({
    id: m.id,
    date: formatDate(m.createdAt, true),
    movementNumber: m.movementNumber,
    type: MOVEMENT_LABELS[m.type] || m.type,
    documentNo: m.documentNo || '-',
    quantity: m.items.reduce((sum: number, i: any) => sum + i.quantity, 0),
    user: m.createdBy?.name || '-',
  }));

const purchaseRows = (orders: any[]) =>
  orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    supplier: o.supplier?.name || '-',
    status: STATUS_LABELS[o.status] || o.status,
    date: formatDate(o.orderDate),
    ordered: o.items.reduce((sum: number, i: any) => sum + i.orderedQuantity, 0),
    received: o.items.reduce((sum: number, i: any) => sum + i.receivedQuantity, 0),
    total: Number(o.totalAmount),
  }));

function PerformanceReport() {
  const { data, error } = useApi<any>('/api/v1/analytics/retail');
  if (error) return <FormError message={error} />;
  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Yükleniyor...</div>;
  if (data.transactionCount === 0) {
    return <EmptyState title="Son 30 günde satış yok" description="Kasadan satış yapıldıkça performans rakamları burada görünür." />;
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard title="Net Satış (30 gün)" value={formatCurrency(data.netSales)} icon={DollarSign} variant="success" />
      <MetricCard title="Satış Adedi" value={formatNumber(data.transactionCount)} icon={ShoppingCart} variant="info" />
      <MetricCard title="Satılan Ürün" value={formatNumber(data.unitsSold)} icon={Package} variant="info" />
      <MetricCard title="Ortalama Sepet" value={formatCurrency(data.averageBasketValue)} icon={TrendingUp} variant="success" />
      {data.grossMarginPercent !== undefined && (
        <MetricCard title="Brüt Marj" value={`%${data.grossMarginPercent.toFixed(1)}`} icon={TrendingUp} variant="success" />
      )}
      <MetricCard title="İade Oranı" value={`%${data.returnRatePercent.toFixed(1)}`} icon={RefreshCw} variant="warning" />
    </div>
  );
}

export default function ReportsPage() {
  const [activeCategory, setActiveCategory] = useState('stock');
  const [exportError, setExportError] = useState('');

  const downloadValuation = async () => {
    setExportError('');
    try {
      const res = await fetch('/api/v1/reports/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportType: 'STOCK_VALUATION', format: 'CSV' }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || `Dışa aktarma başarısız (HTTP ${res.status}).`);
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `stok-degerleme-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setExportError(err.message);
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="Raporlama & Stok Değerleme Merkezi"
        subtitle="Stok değerleme, hareket, satın alma ve satış performansı raporları."
        breadcrumbs={[{ label: 'Raporlar' }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadValuation}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4 text-sky-400" />
              <span>Stok Değerleme CSV İndir</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              <span>Yazdır / PDF</span>
            </button>
          </div>
        }
      />

      <FormError message={exportError} />

      <div className="mb-6">
        <Tabs
          tabs={[
            { id: 'stock', label: 'Stok & Değerleme Raporları', icon: BarChart3 },
            { id: 'movements', label: 'Stok Hareket Raporları (son 100)', icon: RefreshCw },
            { id: 'purchase', label: 'Satın Alma Raporları', icon: FileText },
            { id: 'performance', label: 'Performans & Analiz', icon: TrendingUp },
          ]}
          activeTab={activeCategory}
          onChange={setActiveCategory}
        />
      </div>

      {activeCategory === 'stock' && <ValuationReport />}
      {activeCategory === 'movements' && (
        <RemoteReportTable
          key="movements"
          url="/api/v1/stock/movements?limit=100"
          columns={MOVEMENT_COLUMNS}
          toRows={movementRows}
          fileName="didim-stok-hareket-raporu"
          empty="Henüz stok hareketi yok"
        />
      )}
      {activeCategory === 'purchase' && (
        <RemoteReportTable
          key="purchase"
          url="/api/v1/purchase-orders"
          columns={PURCHASE_COLUMNS}
          toRows={purchaseRows}
          fileName="didim-satin-alma-raporu"
          empty="Henüz satın alma siparişi yok"
        />
      )}
      {activeCategory === 'performance' && <PerformanceReport />}
    </AppShell>
  );
}

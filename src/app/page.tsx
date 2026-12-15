import React from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { ActivityTimeline } from '@/components/ui/ActivityTimeline';
import { formatCurrency, formatNumber } from '@/lib/formatters';
import { getDashboardSummary } from '@/lib/services/dashboard-service';
import { getPageSession } from '@/lib/page-auth';
import { canViewCost } from '@/lib/cost-visibility';
import { runAsTenant } from '@/lib/prisma';
import { 
  Package, 
  Layers, 
  Warehouse, 
  AlertTriangle, 
  TrendingUp, 
  Truck, 
  ArrowLeftRight, 
  FileCheck, 
  ShoppingCart, 
  Receipt, 
  ShieldAlert, 
  CheckCircle2, 
  Clock, 
  BarChart3,
  PieChart as PieIcon,
  Zap,
  ArrowUpRight
} from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getPageSession();
  const { tenantId } = session;
  const costVisible = canViewCost(session);

  let kpiData;
  try {
    kpiData = await runAsTenant(tenantId, () => getDashboardSummary({ tenantId, costVisible }));
  } catch (e) {
    kpiData = {
      totalPhysicalStock: 0,
      totalSellableStock: 0,
      totalReservedStock: 0,
      totalQuarantineStock: 0,
      totalStockCost: costVisible ? 0 : undefined,
      potentialSalesValue: 0,
      criticalStockCount: 0,
      outOfStockCount: 0,
      negativeStockCount: 0,
      todayReceivedQty: 0,
      todayDispatchedQty: 0,
      pendingPO: 0,
      pendingGoodsReceipts: 0,
      pendingCountSessions: 0,
      invoiceMatchErrors: 0,
      categoryDistribution: costVisible ? [] : undefined,
      brandDistribution: costVisible ? [] : undefined,
      activityStream: [],
    };
  }
  const totalStockCost = kpiData.totalStockCost ?? 0;

  return (
    <AppShell tenantId={session.tenantCode} tenantName={session.tenantName} userEmail={session.email} roles={session.roles}>
      <PageHeader
        title="Operasyon Komuta Merkezi"
        subtitle={`${session.tenantName} depo, stok, mal kabul ve operasyonel canlı performans özeti.`}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/stock-control"
              className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3 py-2 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4 text-sky-400" />
              <span>Stok Kontrol Merkezi</span>
            </Link>
            <Link
              href="/reports"
              className="bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs px-3 py-2 rounded-xl border border-slate-200 transition-colors flex items-center gap-1.5"
            >
              <BarChart3 className="w-4 h-4 text-slate-500" />
              <span>Raporlar</span>
            </Link>
          </div>
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          title="Toplam Fiziksel Stok"
          value={formatNumber(kpiData.totalPhysicalStock)}
          subtext="Tüm Depolar & Raflar Toplamı"
          icon={Package}
          variant="info"
          href="/stock-control"
        />
        {costVisible ? (
          <MetricCard
            title="Toplam Stok Maliyeti"
            value={formatCurrency(totalStockCost)}
            subtext="Ortalama Alış Maliyeti ile"
            icon={Layers}
            variant="success"
            href="/reports"
          />
        ) : (
          <MetricCard
            title="Potansiyel Satış Değeri"
            value={formatCurrency(kpiData.potentialSalesValue)}
            subtext="Stok, Satış Fiyatı ile"
            icon={Layers}
            variant="success"
            href="/reports"
          />
        )}
        <MetricCard
          title="Satılabilir Stok"
          value={formatNumber(kpiData.totalSellableStock)}
          subtext="Satışa Hazır Stok"
          icon={CheckCircle2}
          variant="success"
          href="/stock-control?status=SELLABLE"
        />
        <MetricCard
          title="Karantina Stok"
          value={formatNumber(kpiData.totalQuarantineStock)}
          subtext="Hasarlı veya İncelemedeki Stok"
          icon={ShieldAlert}
          variant="warning"
          href="/stock-control?status=QUARANTINE"
        />
      </div>

      {/* Operational Alerts & Secondary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-3 text-rose-900">
          <div className="text-[11px] font-bold uppercase text-rose-700">Kritik Stok</div>
          <div className="text-xl font-black mt-1 text-rose-900">{kpiData.criticalStockCount} Varyant</div>
          <Link href="/stock-control?status=CRITICAL" className="text-[10px] font-bold underline mt-1 block">İncele →</Link>
        </div>

        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 text-amber-900">
          <div className="text-[11px] font-bold uppercase text-amber-700">Stoksuz Varyant</div>
          <div className="text-xl font-black mt-1 text-amber-900">{kpiData.outOfStockCount} Beden/Renk</div>
          <Link href="/products?status=OUT_OF_STOCK" className="text-[10px] font-bold underline mt-1 block">Görüntüle →</Link>
        </div>

        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3 text-emerald-900">
          <div className="text-[11px] font-bold uppercase text-emerald-700">Bugün Gelen</div>
          <div className="text-xl font-black mt-1 text-emerald-900">+{kpiData.todayReceivedQty} Adet</div>
          <Link href="/goods-receipts" className="text-[10px] font-bold underline mt-1 block">Mal Kabul →</Link>
        </div>

        <div className="bg-sky-50/80 border border-sky-200 rounded-xl p-3 text-sky-900">
          <div className="text-[11px] font-bold uppercase text-sky-700">Bugün Çıkan</div>
          <div className="text-xl font-black mt-1 text-sky-900">-{kpiData.todayDispatchedQty} Adet</div>
          <Link href="/reports" className="text-[10px] font-bold underline mt-1 block">Hareketler →</Link>
        </div>

        <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl p-3 text-indigo-900">
          <div className="text-[11px] font-bold uppercase text-indigo-700">Bekleyen Sipariş</div>
          <div className="text-xl font-black mt-1 text-indigo-900">{kpiData.pendingPO} Sipariş</div>
          <Link href="/purchase-orders" className="text-[10px] font-bold underline mt-1 block">Onayla →</Link>
        </div>

        <div className="bg-purple-50/80 border border-purple-200 rounded-xl p-3 text-purple-900">
          <div className="text-[11px] font-bold uppercase text-purple-700">Fatura Hatası</div>
          <div className="text-xl font-black mt-1 text-purple-900">{kpiData.invoiceMatchErrors} Fatura</div>
          <Link href="/invoices" className="text-[10px] font-bold underline mt-1 block">Eşleştir →</Link>
        </div>
      </div>

      {/* Main Analytics Charts & Timeline Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Category Distribution Breakdown */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <PieIcon className="w-4 h-4 text-purple-600" />
                  Kategori Bazlı Stok Değeri Dağılımı (Gerçek Veri)
                </h3>
                <p className="text-xs text-slate-500">Kategorilere göre toplam envanter maliyet değeri</p>
              </div>
            </div>

            {!kpiData.categoryDistribution ? (
              <div className="p-8 text-center text-xs text-slate-400">Kategori bazlı stok maliyeti yalnızca &quot;Maliyet görme&quot; yetkisi olan kullanıcıya görünür.</div>
            ) : kpiData.categoryDistribution.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Veritabanında kategori bazlı stok kaydı henüz oluşmadı.</div>
            ) : (
              <div className="space-y-3 text-xs">
                {kpiData.categoryDistribution.map((cat: any, i: number) => {
                  const pct = totalStockCost > 0 ? (cat.value / totalStockCost) * 100 : 0;
                  return (
                    <div key={i} className="space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span className="text-slate-800">{cat.name}</span>
                        <span className="text-slate-600">{formatCurrency(cat.value)} ({pct.toFixed(1)}%)</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-slate-900" style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right 1 column: Operational Timeline Stream */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-700" />
                Operasyon Aktivite Akışı (Canlı Stok Hareketleri)
              </h3>
              <p className="text-xs text-slate-500">Son stok hareketleri</p>
            </div>
            <Link href="/audit-logs" className="text-xs font-bold text-slate-900 hover:underline flex items-center gap-1">
              Tümü <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto pr-1">
            <ActivityTimeline items={kpiData.activityStream as any} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}

import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { 
  Package, 
  Layers, 
  Warehouse, 
  Smartphone, 
  Barcode, 
  FileText, 
  TrendingUp, 
  ShieldCheck, 
  Building2, 
  UserCheck, 
  AlertTriangle,
  ArrowUpRight
} from 'lucide-react';

export default async function DashboardPage() {
  const headerList = await headers();
  const userId = headerList.get('x-user-id') || 'usr-sample';
  const tenantId = headerList.get('x-tenant-id') || 'DIDIM-001';
  const email = headerList.get('x-user-email') || 'admin@didimkiyi.com';
  const rolesRaw = headerList.get('x-user-roles') || '["ADMIN"]';
  const roles: string[] = JSON.parse(rolesRaw);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation */}
      <header className="bg-slate-900/90 border-b border-slate-800 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center shadow-md shadow-sky-500/20">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white tracking-wide">DİDİM KIYI EXPORT</h1>
              <p className="text-xs text-sky-400 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Tenant ID: {tenantId}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-slate-200">{email}</p>
              <p className="text-xs text-slate-400 font-mono">Rol: {roles.join(', ')}</p>
            </div>
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold px-3 py-2 rounded-lg border border-slate-700 transition-colors cursor-pointer"
              >
                Çıkış Yap
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Welcome & Status Banner */}
        <div className="bg-gradient-to-r from-sky-950/80 via-slate-900 to-indigo-950/80 border border-sky-800/40 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold px-2.5 py-1 rounded-full">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Faz 1 Aktif — Multi-Tenant & RLS Korumalı Sistem</span>
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              Hoş Geldiniz, Didim Depo & Stok Yönetimi
            </h2>
            <p className="text-sm text-slate-400">
              Gerçek zamanlı stok hareketleri, barkod etiketi ve Android el terminali yönetimi.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/mobile"
              className="bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-lg shadow-sky-600/20 transition-all flex items-center gap-2"
            >
              <Smartphone className="w-4 h-4" />
              <span>El Terminali Ekranı</span>
            </Link>
          </div>
        </div>

        {/* Metric Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden group hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Toplam Ürün</span>
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-3xl font-extrabold text-white">128</p>
              <p className="text-xs text-emerald-400 mt-1 font-medium flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> +12 yeni varyant bu hafta
              </p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden group hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Toplam Stok Miktarı</span>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-3xl font-extrabold text-white">4,850</p>
              <p className="text-xs text-slate-400 mt-1">2 Lokasyon Toplamı</p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden group hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Depo / Mağaza</span>
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center">
                <Warehouse className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-3xl font-extrabold text-white">2 Lokasyon</p>
              <p className="text-xs text-purple-400 mt-1">Didim Ana Depo & Mağaza</p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden group hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Kritik Stok Uyarısı</span>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-3xl font-extrabold text-amber-400">3 Ürün</p>
              <p className="text-xs text-amber-400/80 mt-1">Sipariş Seviyesinin Altında</p>
            </div>
          </div>
        </div>

        {/* Quick Navigation Modules */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-white tracking-wide">Sistem Modülleri</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
              <h4 className="text-base font-bold text-white">Ürün & Varyant Yönetimi</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Beden, renk ve sezona göre varyant üretimi. Alış/satış fiyatları ve kritik stok seviyeleri.
              </p>
              <div className="pt-2">
                <span className="text-xs font-semibold text-sky-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Ürün Listesi <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <Barcode className="w-5 h-5" />
              </div>
              <h4 className="text-base font-bold text-white">Barkod & Etiket Basımı</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                EAN-13 / Code128 barkod üretimi. 50x30mm termal etiket basımı ve kalibrasyon testi.
              </p>
              <div className="pt-2">
                <span className="text-xs font-semibold text-indigo-400 flex items-center gap-1">
                  Etiket Tasarımcısı <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <h4 className="text-base font-bold text-white">Raporlar & Audit Logs</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Lokasyon bazlı stok, hareket raporları, kullanıcı işlem günlükleri ve Excel dışa aktarma.
              </p>
              <div className="pt-2">
                <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                  Raporları Görüntüle <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
        Didim Kıyı Export Depo ve Stok Yönetim Sistemi v1.0.0 — Production-Ready Next.js & PostgreSQL
      </footer>
    </div>
  );
}

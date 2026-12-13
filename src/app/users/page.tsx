'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { DataTable, Column } from '@/components/ui/DataTable';
import { 
  UserCog, 
  Plus, 
  Search, 
  ShieldCheck, 
  Mail, 
  CheckCircle2, 
  X,
  Warehouse,
  User,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { formatDate } from '@/lib/formatters';
import { PinModal } from './PinModal';
import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/permission-labels';
import { labelFor } from '@/lib/status-labels';
import { matchesSearch } from '@/lib/client/use-api';

interface UserItem {
  id: string;
  name: string;
  email: string;
  status: string;
  createdAt: string;
  roles: string[];
  warehouses: string[];
  isManager: boolean;
  hasPin: boolean;
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    roleName: 'WAREHOUSE_STAFF',
  });

  const [pinUser, setPinUser] = useState<UserItem | null>(null);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/users');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setUsers(data.data);
      }
    } catch (err) {
      console.error('Kullanıcılar yüklenirken hata:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.password) {
      setErrorMsg('Tüm zorunlu alanları doldurun.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Kullanıcı eklenemedi.');
      }

      setIsModalOpen(false);
      setFormData({
        name: '',
        email: '',
        password: '',
        roleName: 'WAREHOUSE_STAFF',
      });
      fetchUsers();
    } catch (err: any) {
      setErrorMsg(err.message || 'Kullanıcı eklenirken hata oluştu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.roles.some((r) => r.toLowerCase().includes(q) || matchesSearch(searchQuery, labelFor(ROLE_LABELS, r)))
    );
  });

  const columns: Column<UserItem>[] = [
    {
      key: 'name',
      header: 'Kullanıcı Adı & E-Posta',
      sortable: true,
      accessor: (row: UserItem) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center flex-shrink-0 shadow-sm">
            <User className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="font-bold text-xs text-slate-900">{row.name}</div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
              <Mail className="w-3 h-3 text-slate-400" /> {row.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Roller & Yetkiler',
      accessor: (row: UserItem) => (
        <div className="flex flex-wrap gap-1">
          {row.roles && row.roles.length > 0 ? (
            row.roles.map((r: string, i: number) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200 uppercase"
              >
                {labelFor(ROLE_LABELS, r)}
              </span>
            ))
          ) : (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
              OPERATÖR
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'warehouses',
      header: 'Erişilebilir Depolar',
      accessor: (row: UserItem) => (
        <div className="text-xs">
          {row.warehouses && row.warehouses.length > 0 ? (
            <div className="flex items-center gap-1 text-slate-700 font-medium">
              <Warehouse className="w-3.5 h-3.5 text-sky-600" /> {row.warehouses.join(', ')}
            </div>
          ) : (
            <span className="text-slate-500 text-[11px]">Tüm Depolar (Ana Yetkili)</span>
          )}
        </div>
      ),
    },
    {
      key: 'pin',
      header: 'Yönetici PIN',
      accessor: (row: UserItem) =>
        row.isManager && row.status === 'ACTIVE' ? (
          <button
            type="button"
            onClick={() => setPinUser(row)}
            className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer whitespace-nowrap"
          >
            {row.hasPin ? 'PIN Değiştir' : 'PIN Ata'}
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">—</span>
        ),
    },
    {
      key: 'createdAt',
      header: 'Kayıt Tarihi',
      accessor: (row: UserItem) => (
        <span className="text-xs text-slate-600">{formatDate(row.createdAt)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (row: UserItem) => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
            row.status === 'ACTIVE'
              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              : 'bg-rose-100 text-rose-800 border border-rose-200'
          }`}
        >
          <CheckCircle2 className="w-3 h-3" /> {row.status === 'ACTIVE' ? 'Aktif' : 'Pasif'}
        </span>
      ),
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Kullanıcı ve Yetki Yönetimi"
        subtitle="Sistem kullanıcıları, yetki rolleri, mobil terminal erişimleri ve depo izin yetkileri."
        actions={
          <div className="flex items-center gap-2">
            <Link href="/users/roles" className="bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-semibold text-xs px-3.5 py-2 transition-colors">
              Rol yetkileri
            </Link>
            <button
              onClick={fetchUsers}
              className="p-2 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 transition-colors cursor-pointer"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3.5 py-2 rounded-xl shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-sky-400" />
              <span>Yeni Kullanıcı Ekle</span>
            </button>
          </div>
        }
      />

      {/* Metric Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <MetricCard
          title="Toplam Kullanıcı"
          value={users.length.toString()}
          subtext="Sistemdeki tüm hesaplar"
          icon={UserCog}
          variant="info"
        />
        <MetricCard
          title="Aktif Depo Personeli"
          value={users.filter((u) => u.status === 'ACTIVE').length.toString()}
          subtext="Oturum açabilir durumda"
          icon={CheckCircle2}
          variant="success"
        />
        <MetricCard
          title="Güvenlik & Rol Uyumu"
          value="Rol Denetimi Etkin"
          subtext="Oturumlar imzalı belirteçle korunur"
          icon={ShieldCheck}
          variant="default"
        />
      </div>

      {/* Main Table Container */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ad, e-posta veya yetki rolü ile kullanıcı arayın..."
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredUsers}
          isLoading={isLoading}
          keyExtractor={(row) => row.id}
        />
      </div>

      {pinUser && <PinModal user={pinUser} onClose={() => setPinUser(null)} onSaved={fetchUsers} />}

      {/* Add User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserCog className="w-4 h-4 text-sky-600" />
                Yeni Kullanıcı Tanımla
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ad Soyad *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ahmet Yılmaz"
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">E-Posta Adresi *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="ahmet@didimkiyi.com"
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Şifre *</label>
                <input
                  type="password"
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Yetki Rolü</label>
                <select
                  value={formData.roleName}
                  onChange={(e) => setFormData({ ...formData, roleName: e.target.value })}
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
                >
                  {Object.entries(ROLE_LABELS).map(([name, label]) => (
                    <option key={name} value={name}>{name === 'ADMIN' ? `${label} (tam yetki)` : label}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-md transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Kullanıcı Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

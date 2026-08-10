'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { DataTable, Column } from '@/components/ui/DataTable';
import { 
  Users, 
  Plus, 
  Search, 
  Building2, 
  Phone, 
  Mail, 
  FileText, 
  CheckCircle2, 
  X,
  CreditCard,
  MapPin,
  RefreshCw,
  Loader2
} from 'lucide-react';

interface SupplierItem {
  id: string;
  company: string;
  contact?: string;
  taxOffice?: string;
  taxNo?: string;
  phone?: string;
  email?: string;
  address?: string;
  iban?: string;
  status: boolean;
  createdAt: string;
}

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    company: '',
    contact: '',
    phone: '',
    email: '',
    taxOffice: '',
    taxNo: '',
    address: '',
    iban: '',
  });

  const fetchSuppliers = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/supplier');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setSuppliers(data.data);
      }
    } catch (err) {
      console.error('Tedarikçiler yüklenirken hata:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.company.trim()) {
      setErrorMsg('Firma adı zorunludur.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/supplier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Tedarikçi oluşturulamadı.');
      }

      setIsModalOpen(false);
      setFormData({
        company: '',
        contact: '',
        phone: '',
        email: '',
        taxOffice: '',
        taxNo: '',
        address: '',
        iban: '',
      });
      fetchSuppliers();
    } catch (err: any) {
      setErrorMsg(err.message || 'Tedarikçi eklenirken hata oluştu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredSuppliers = suppliers.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      s.company.toLowerCase().includes(q) ||
      (s.contact && s.contact.toLowerCase().includes(q)) ||
      (s.taxNo && s.taxNo.includes(q)) ||
      (s.phone && s.phone.includes(q)) ||
      (s.email && s.email.toLowerCase().includes(q))
    );
  });

  const columns: Column<SupplierItem>[] = [
    {
      key: 'company',
      header: 'Firma / Şirket Adı',
      sortable: true,
      accessor: (row: SupplierItem) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 font-bold flex items-center justify-center flex-shrink-0 border border-slate-200">
            <Building2 className="w-4 h-4 text-sky-600" />
          </div>
          <div>
            <div className="font-bold text-xs text-slate-900">{row.company}</div>
            {row.contact && <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">Yetkili: {row.contact}</div>}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'İletişim Bilgileri',
      accessor: (row: SupplierItem) => (
        <div className="space-y-1 text-xs">
          {row.phone && (
            <div className="flex items-center gap-1.5 text-slate-700">
              <Phone className="w-3.5 h-3.5 text-slate-400" /> {row.phone}
            </div>
          )}
          {row.email && (
            <div className="flex items-center gap-1.5 text-slate-600">
              <Mail className="w-3.5 h-3.5 text-slate-400" /> {row.email}
            </div>
          )}
          {!row.phone && !row.email && <span className="text-slate-400 text-[11px]">Girilmedi</span>}
        </div>
      ),
    },
    {
      key: 'taxNo',
      header: 'Vergi Dairesi & No',
      accessor: (row: SupplierItem) => (
        <div className="text-xs">
          {row.taxOffice || row.taxNo ? (
            <div>
              <div className="font-semibold text-slate-800">{row.taxOffice || 'Belirtilmedi'}</div>
              <div className="text-[11px] text-slate-500 font-mono">VKN: {row.taxNo || '-'}</div>
            </div>
          ) : (
            <span className="text-slate-400 text-[11px]">Kayıt Yok</span>
          )}
        </div>
      ),
    },
    {
      key: 'iban',
      header: 'IBAN & Adres',
      accessor: (row: SupplierItem) => (
        <div className="text-xs space-y-1">
          {row.iban && (
            <div className="font-mono text-[11px] text-slate-700 flex items-center gap-1">
              <CreditCard className="w-3 h-3 text-slate-400" /> {row.iban}
            </div>
          )}
          {row.address && (
            <div className="text-[11px] text-slate-500 truncate max-w-xs flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" /> {row.address}
            </div>
          )}
          {!row.iban && !row.address && <span className="text-slate-400 text-[11px]">-</span>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (row: SupplierItem) => (
        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${row.status ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
          <CheckCircle2 className="w-3 h-3" /> {row.status ? 'Aktif Tedarikçi' : 'Pasif'}
        </span>
      ),
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Tedarikçi Yönetimi"
        subtitle="Mal kabul, satın alma ve fatura eşleştirme süreçlerindeki onaylı tedarikçi firmalar ve iletişim detayları."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={fetchSuppliers}
              className="p-2 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 transition-colors cursor-pointer"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs px-3.5 py-2 rounded-xl shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Yeni Tedarikçi Ekle</span>
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <MetricCard
          title="Toplam Tedarikçi"
          value={suppliers.length.toString()}
          subtext="Sistemde kayıtlı firmalar"
          icon={Building2}
          variant="info"
        />
        <MetricCard
          title="Aktif Tedarikçi"
          value={suppliers.filter((s) => s.status).length.toString()}
          subtext="Sipariş ve mal kabule açık"
          icon={CheckCircle2}
          variant="success"
        />
        <MetricCard
          title="Fatura & Eşleşme Uyumluluğu"
          value="%100"
          subtext="PostgreSQL Tam Onaylı"
          icon={FileText}
          variant="default"
        />
      </div>

      {/* Search & Main Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Firma adı, yetkili, VKN veya telefon ile tedarikçi arayın..."
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredSuppliers}
          isLoading={isLoading}
          keyExtractor={(row) => row.id}
        />
      </div>

      {/* Add Supplier Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-sky-600" />
                Yeni Tedarikçi Tanımla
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

            <form onSubmit={handleCreateSupplier} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Firma / Şirket Unvanı *</label>
                <input
                  type="text"
                  required
                  value={formData.company}
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                  placeholder="Örn: Ege Kumaş Dokuma San. Tic. A.Ş."
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Yetkili Kişi</label>
                  <input
                    type="text"
                    value={formData.contact}
                    onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                    placeholder="Ahmet Yılmaz"
                    className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="0256 811 00 00"
                    className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-posta</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="siparis@egekumas.com"
                    className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vergi No (VKN)</label>
                  <input
                    type="text"
                    value={formData.taxNo}
                    onChange={(e) => setFormData({ ...formData, taxNo: e.target.value })}
                    placeholder="1234567890"
                    className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vergi Dairesi</label>
                  <input
                    type="text"
                    value={formData.taxOffice}
                    onChange={(e) => setFormData({ ...formData, taxOffice: e.target.value })}
                    placeholder="Didim V.D."
                    className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">IBAN</label>
                  <input
                    type="text"
                    value={formData.iban}
                    onChange={(e) => setFormData({ ...formData, iban: e.target.value })}
                    placeholder="TR00 0000 0000 0000 0000 0000 00"
                    className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Adres</label>
                <textarea
                  rows={2}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Sanayi Sitesi No: 42 Didim / Aydın"
                  className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                />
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
                  className="px-5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-md transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

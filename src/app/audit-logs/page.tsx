'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { DataTable, Column } from '@/components/ui/DataTable';
import { 
  Clock, 
  Search, 
  User, 
  ShieldCheck, 
  FileCode, 
  ChevronDown, 
  ChevronRight, 
  Filter,
  RefreshCw,
  Activity
} from 'lucide-react';
import { formatDate } from '@/lib/formatters';

interface AuditLogItem {
  id: string;
  action: string;
  entity: string;
  entityId?: string;
  details: any;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
  user?: {
    name: string;
    email: string;
  };
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAction, setSelectedAction] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (selectedAction) params.set('action', selectedAction);

      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setLogs(data.data);
      }
    } catch (err) {
      console.error('Audit logları yüklenirken hata:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [selectedAction]);

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const columns: Column<AuditLogItem>[] = [
    {
      key: 'action',
      header: 'İşlem (Action)',
      sortable: true,
      accessor: (row: AuditLogItem) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => toggleExpand(row.id)}
            className="p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            {expandedId === row.id ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <div>
            <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-900 text-sky-400 border border-slate-800">
              {row.action}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'entity',
      header: 'Varlık / Nesne',
      accessor: (row: AuditLogItem) => (
        <div className="text-xs">
          <div className="font-bold text-slate-800">{row.entity}</div>
          {row.entityId && <div className="text-[11px] font-mono text-slate-500">ID: {row.entityId}</div>}
        </div>
      ),
    },
    {
      key: 'user',
      header: 'İşlemi Yapan Kullanıcı',
      accessor: (row: AuditLogItem) => (
        <div className="flex items-center gap-2 text-xs">
          <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-bold flex items-center justify-center flex-shrink-0 border border-slate-200">
            <User className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="font-bold text-slate-900">{row.user?.name || 'Sistem / Otomatik'}</div>
            {row.user?.email && <div className="text-[11px] text-slate-500">{row.user.email}</div>}
          </div>
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: 'Tarih & Saat',
      accessor: (row: AuditLogItem) => (
        <div className="text-xs text-slate-700 font-medium">
          {formatDate(row.createdAt, true)}
        </div>
      ),
    },
  ];

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Sistem & Operasyon Denetim Logları"
        subtitle="Veritabanında gerçekleşen tüm mal kabul, stok transferi, sayım ve kullanıcı işlemlerinin silinemez güvenlik kayıtları."
        actions={
          <button
            onClick={fetchLogs}
            className="p-2 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Yenile</span>
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <MetricCard
          title="Toplam Denetim Kaydı"
          value={logs.length.toString()}
          subtext="Gözlemlenen olay sayısı"
          icon={Activity}
          variant="info"
        />
        <MetricCard
          title="Kayıt Bütünlüğü"
          value="İmzalı (Immutable)"
          subtext="PostgreSQL Audit Trigger Guarded"
          icon={ShieldCheck}
          variant="success"
        />
        <MetricCard
          title="Son İşlem Zamanı"
          value={logs.length > 0 ? formatDate(logs[0].createdAt, true) : 'Kayıt Yok'}
          subtext="Gerçek Zamanlı Log Akışı"
          icon={Clock}
          variant="default"
        />
      </div>

      {/* Filters and Search */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden p-4 space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchLogs()}
              placeholder="İşlem türü, nesne adı veya ID ile arayın (Enter)..."
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="p-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
            >
              <option value="">Tüm İşlem Tipleri</option>
              <option value="STOCK_MOVEMENT">STOCK_MOVEMENT</option>
              <option value="STOCK_TRANSFER">STOCK_TRANSFER</option>
              <option value="SUPPLIER_CREATE">SUPPLIER_CREATE</option>
              <option value="USER_CREATE">USER_CREATE</option>
              <option value="COUNT_START">COUNT_START</option>
              <option value="COUNT_APPROVE">COUNT_APPROVE</option>
              <option value="DRAFT_CREATE">DRAFT_CREATE</option>
            </select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={logs}
          isLoading={isLoading}
          keyExtractor={(row) => row.id}
        />

        {/* Expanded JSON details viewer */}
        {expandedId && (
          <div className="p-4 bg-slate-900 text-slate-100 rounded-xl space-y-2 font-mono text-xs overflow-x-auto shadow-inner border border-slate-800">
            <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-2">
              <span className="flex items-center gap-2 text-sky-400 font-bold">
                <FileCode className="w-4 h-4" /> Detaylı JSON Payload
              </span>
              <span>LOG ID: {expandedId}</span>
            </div>
            <pre className="text-emerald-400 leading-relaxed">
              {JSON.stringify(logs.find((l) => l.id === expandedId)?.details, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </AppShell>
  );
}

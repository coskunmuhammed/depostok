'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatDate } from '@/lib/formatters';
import { api } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormError } from '@/components/ui/FormError';
import { Bell, CheckCheck, AlertTriangle, AlertCircle, Info, CheckCircle2, ArrowRight } from 'lucide-react';
import Link from 'next/link';

interface NotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO' | 'SUCCESS';
  linkHref?: string;
  isRead: boolean;
  createdAt: Date | string;
}

// Notifications store the record they are about, not a link.
const ENTITY_PAGES: Record<string, string> = {
  Product: '/products',
  ProductVariant: '/stock-control',
  StockBalance: '/stock-control',
  CountSession: '/counts',
  PurchaseOrder: '/purchase-orders',
  GoodsReceipt: '/goods-receipts',
  InvoiceRecord: '/invoices',
  SupplierReturn: '/supplier-returns',
};

export default function NotificationsPage() {
  const { data, error, isLoading, reload } = useApi<any[]>('/api/v1/notifications');
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [actionError, setActionError] = useState('');

  const notifications: NotificationRecord[] = (data || []).map((n) => ({
    ...n,
    linkHref: ENTITY_PAGES[n.entityType],
  }));
  const filtered = notifications.filter(n => filter === 'ALL' || !n.isRead);

  const post = async (url: string) => {
    setActionError('');
    try {
      await api(url, { method: 'POST' });
      reload();
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="Bildirim Merkezi"
        subtitle="Kritik stok, fatura uyuşmazlığı, fazla mal kabul ve sipariş onay bildirimleri."
        breadcrumbs={[{ label: 'Bildirimler' }]}
        actions={
          <button
            type="button"
            onClick={() => post('/api/v1/notifications/read-all')}
            className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            <span>Tümünü Okundu Yap</span>
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <button
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${filter === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              Tüm Bildirimler ({notifications.length})
            </button>
            <button
              onClick={() => setFilter('UNREAD')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${filter === 'UNREAD' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              Okunmamış ({notifications.filter(n => !n.isRead).length})
            </button>
          </div>
        </div>

        <FormError message={error || actionError} />

        <div className="divide-y divide-slate-100">
          {isLoading && !data && <div className="py-8 text-center text-xs text-slate-400">Yükleniyor...</div>}
          {data && filtered.length === 0 && (
            <EmptyState
              title={filter === 'UNREAD' ? 'Okunmamış bildirim yok' : 'Henüz bildirim yok'}
              description="Yeni bir bildirim oluştuğunda burada görünür."
            />
          )}
          {filtered.map((item) => (
            <div key={item.id} className="py-3 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  {item.severity === 'CRITICAL' && <AlertCircle className="w-5 h-5 text-rose-600" />}
                  {item.severity === 'WARNING' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                  {item.severity === 'SUCCESS' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                  {item.severity === 'INFO' && <Info className="w-5 h-5 text-sky-600" />}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-slate-900">{item.title}</h4>
                    {!item.isRead && (
                      <>
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <button
                          type="button"
                          onClick={() => post(`/api/v1/notifications/${item.id}/read`)}
                          className="text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
                        >
                          Okundu yap
                        </button>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{item.message}</p>
                  <div className="text-[10px] text-slate-400 mt-1">{formatDate(item.createdAt, true)}</div>
                </div>
              </div>

              {item.linkHref && (
                <Link
                  href={item.linkHref}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <span>İncele</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

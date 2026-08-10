'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/formatters';
import { Bell, CheckCheck, Filter, AlertTriangle, AlertCircle, Info, CheckCircle2, ArrowRight, Settings } from 'lucide-react';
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

const SAMPLE_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: 'notif-1',
    type: 'CRITICAL_STOCK',
    title: 'Kritik Stok Uyarısı',
    message: 'Slim Fit Siyah Polo Yaka Tişört (M Beden) stok miktarı kritik seviye (3 adet) altına düştü.',
    severity: 'WARNING',
    linkHref: '/stock-control',
    isRead: false,
    createdAt: '2026-07-27T11:45:00',
  },
  {
    id: 'notif-2',
    type: 'INVOICE_MISMATCH',
    title: 'Fatura Eşleşme Hatası',
    message: 'FAT-2026-004 numaralı tedarikçi faturasında fiyat farkı tespit edildi.',
    severity: 'CRITICAL',
    linkHref: '/invoices',
    isRead: false,
    createdAt: '2026-07-27T10:30:00',
  },
  {
    id: 'notif-3',
    type: 'PO_APPROVED',
    title: 'Satın Alma Siparişi Onaylandı',
    message: 'PO-2026-0012 numaralı sipariş yönetici tarafından onaylandı.',
    severity: 'SUCCESS',
    linkHref: '/purchase-orders',
    isRead: true,
    createdAt: '2026-07-26T16:00:00',
  },
];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRecord[]>(SAMPLE_NOTIFICATIONS);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  const filtered = notifications.filter(n => filter === 'ALL' || !n.isRead);

  const markAllRead = () => {
    setNotifications(notifications.map(n => ({ ...n, isRead: true })));
  };

  return (
    <AppShell tenantName="Didim Kıyı Export" userEmail="admin@didimkiyi.com" roles={['ADMIN']}>
      <PageHeader
        title="Bildirim Merkezi"
        subtitle="Kritik stok, fatura uyuşmazlığı, fazla mal kabul ve sipariş onay bildirimleri."
        breadcrumbs={[{ label: 'Bildirimler' }]}
        actions={
          <button
            onClick={markAllRead}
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

        <div className="divide-y divide-slate-100">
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
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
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

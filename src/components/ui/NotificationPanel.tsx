'use client';

import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  X, 
  Check, 
  CheckCheck, 
  AlertTriangle, 
  Info, 
  AlertCircle, 
  ShieldAlert, 
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { formatDate } from '@/lib/formatters';
import { NOTIFICATION_TYPE_LABELS, labelFor } from '@/lib/status-labels';
import Link from 'next/link';
import { clsx } from 'clsx';

interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NotificationPanel({ isOpen, onClose }: NotificationPanelProps) {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/v1/notifications');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setNotifications(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      await fetch(`/api/v1/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (err) {
      console.error('Mark read failed:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await fetch('/api/v1/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error('Mark all read failed:', err);
    }
  };

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />

      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">Bildirim Merkezi</h2>
              {unreadCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {unreadCount} Yeni
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllAsRead}
                  className="text-xs font-semibold text-sky-600 hover:text-sky-700 flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tümünü Okundu İşaretle</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Bildirimler yükleniyor...</div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Henüz bir bildiriminiz bulunmuyor.</div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={clsx(
                    'p-3.5 rounded-xl border transition-all relative',
                    !item.isRead ? 'bg-sky-50/50 border-sky-200 shadow-xs' : 'bg-white border-slate-200 opacity-80'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.severity === 'CRITICAL' && <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />}
                      {item.severity === 'WARNING' && <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />}
                      {item.severity === 'INFO' && <Info className="w-4 h-4 text-sky-600 flex-shrink-0" />}
                      {item.severity === 'SUCCESS' && <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
                      <span className="text-xs font-bold text-slate-900">{item.title}</span>
                    </div>

                    {!item.isRead && (
                      <button
                        onClick={() => handleMarkAsRead(item.id)}
                        title="Okundu İşaretle"
                        className="text-slate-400 hover:text-sky-600 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.message}</p>

                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 text-[10px] text-slate-400 font-mono">
                    <span>{formatDate(item.createdAt)}</span>
                    <span className="uppercase text-slate-500 font-bold">{labelFor(NOTIFICATION_TYPE_LABELS, item.type)}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="p-3 border-t border-slate-200 bg-slate-50 text-center">
            <Link
              href="/notifications"
              onClick={onClose}
              className="text-xs font-bold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <span>Tüm Bildirim Sayfasını Aç</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

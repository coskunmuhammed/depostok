import React from 'react';
import Link from 'next/link';
import { formatDate } from '@/lib/formatters';
import { 
  Package, 
  Truck, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  User, 
  FileText, 
  FileCheck, 
  RotateCcw,
  Clock
} from 'lucide-react';
import { clsx } from 'clsx';

export interface ActivityItem {
  id: string;
  type: string;
  title: string;
  description?: string;
  user?: string;
  date: Date | string;
  documentNo?: string;
  linkHref?: string;
  severity?: 'info' | 'success' | 'warning' | 'danger';
}

interface ActivityTimelineProps {
  items: ActivityItem[];
  emptyMessage?: string;
}

export function ActivityTimeline({ items, emptyMessage = 'Son aktivite bulunamadı.' }: ActivityTimelineProps) {
  if (!items || items.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-400 border border-slate-200 border-dashed rounded-xl">
        {emptyMessage}
      </div>
    );
  }

  const getIcon = (type: string, severity?: string) => {
    switch (type) {
      case 'MAL_KABUL':
        return <Package className="w-3.5 h-3.5 text-emerald-600" />;
      case 'TRANSFER':
        return <Truck className="w-3.5 h-3.5 text-sky-600" />;
      case 'SAYIM':
        return <FileCheck className="w-3.5 h-3.5 text-purple-600" />;
      case 'REVERSAL':
      case 'IADE':
        return <RotateCcw className="w-3.5 h-3.5 text-amber-600" />;
      case 'ALERT':
      case 'ERROR':
        return <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-slate-600" />;
    }
  };

  return (
    <div className="relative border-l border-slate-200 ml-3 space-y-4 py-1">
      {items.map((item) => {
        return (
          <div key={item.id} className="relative pl-6 group">
            <div className="absolute -left-2.5 top-1.5 w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center shadow-xs">
              {getIcon(item.type, item.severity)}
            </div>

            <div className="bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 hover:bg-white hover:shadow-xs transition-all">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-slate-900">{item.title}</span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {formatDate(item.date, true)}
                </span>
              </div>

              {item.description && (
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.description}</p>
              )}

              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-200/60 pt-1.5">
                <span className="flex items-center gap-1">
                  <User className="w-3 h-3 text-slate-400" />
                  {item.user || 'Sistem'}
                </span>

                {item.documentNo && item.linkHref ? (
                  <Link href={item.linkHref} className="text-slate-900 hover:underline font-bold">
                    #{item.documentNo}
                  </Link>
                ) : item.documentNo ? (
                  <span className="font-mono text-slate-600">#{item.documentNo}</span>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

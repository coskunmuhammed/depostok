import React from 'react';
import { clsx } from 'clsx';

export type StatusVariant = 
  | 'success' 
  | 'warning' 
  | 'danger' 
  | 'info' 
  | 'neutral' 
  | 'purple'
  | 'NORMAL' 
  | 'CRITICAL' 
  | 'OUT_OF_STOCK' 
  | 'NEGATIVE' 
  | 'QUARANTINE' 
  | 'VARIANCE'
  | 'DRAFT'
  | 'PENDING'
  | 'APPROVED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'MATCHED'
  | 'PRICE_MISMATCH'
  | 'QUANTITY_MISMATCH'
  | 'TAX_MISMATCH'
  | 'MULTIPLE_MISMATCH'
  | 'MANUAL_REVIEW';

interface StatusBadgeProps {
  status: StatusVariant | string;
  label?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, label, className, size = 'md' }: StatusBadgeProps) {
  const getBadgeStyle = (st: string) => {
    switch (st) {
      case 'success':
      case 'NORMAL':
      case 'APPROVED':
      case 'COMPLETED':
      case 'MATCHED':
      case 'ACTIVE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'warning':
      case 'CRITICAL':
      case 'PENDING':
      case 'PAUSED':
      case 'IN_PROGRESS':
      case 'WAITING_APPROVAL':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'danger':
      case 'OUT_OF_STOCK':
      case 'NEGATIVE':
      case 'CANCELLED':
      case 'REJECTED':
      case 'PRICE_MISMATCH':
      case 'QUANTITY_MISMATCH':
      case 'TAX_MISMATCH':
      case 'BLOCKED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'info':
      case 'DRAFT':
      case 'LOCAL_DRAFT':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'QUARANTINE':
      case 'VARIANCE':
      case 'purple':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'MANUAL_REVIEW':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      // Several differences at once is the most serious match outcome, so it is filled rather than tinted.
      case 'MULTIPLE_MISMATCH':
        return 'bg-rose-600 text-white border-rose-700';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const formattedLabel = label || status.replace(/_/g, ' ');

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 font-semibold border rounded-full tracking-wide transition-colors',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        getBadgeStyle(status),
        className
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-75" />
      {formattedLabel}
    </span>
  );
}

import React from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';
import { ArrowUpRight, ArrowDownRight, Minus, LucideIcon } from 'lucide-react';

export interface MetricCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  change?: number; // e.g. +5.2 or -2.1
  changeText?: string;
  icon?: LucideIcon;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info';
  href?: string;
  className?: string;
}

export function MetricCard({
  title,
  value,
  subtext,
  change,
  changeText,
  icon: Icon,
  variant = 'default',
  href,
  className,
}: MetricCardProps) {
  const getVariantStyles = () => {
    switch (variant) {
      case 'success':
        return {
          badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
        };
      case 'warning':
        return {
          badge: 'bg-amber-50 text-amber-700 border-amber-200',
          iconBg: 'bg-amber-50 text-amber-600 border-amber-100',
        };
      case 'danger':
        return {
          badge: 'bg-rose-50 text-rose-700 border-rose-200',
          iconBg: 'bg-rose-50 text-rose-600 border-rose-100',
        };
      case 'info':
        return {
          badge: 'bg-sky-50 text-sky-700 border-sky-200',
          iconBg: 'bg-sky-50 text-sky-600 border-sky-100',
        };
      default:
        return {
          badge: 'bg-slate-100 text-slate-700 border-slate-200',
          iconBg: 'bg-slate-100 text-slate-700 border-slate-200',
        };
    }
  };

  const styles = getVariantStyles();

  const CardContent = (
    <div
      className={clsx(
        'bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden group',
        href && 'cursor-pointer hover:border-slate-300',
        className
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{title}</span>
        {Icon && (
          <div className={clsx('w-8 h-8 rounded-lg border flex items-center justify-center transition-transform group-hover:scale-105', styles.iconBg)}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="mt-2.5 flex items-baseline justify-between">
        <div className="text-2xl font-bold text-slate-900 tracking-tight">{value}</div>

        {href && (
          <span className="text-slate-400 group-hover:text-slate-700 transition-colors">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        {change !== undefined && (
          <span
            className={clsx(
              'inline-flex items-center gap-0.5 font-medium px-1.5 py-0.5 rounded border',
              change > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : change < 0 ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-50 text-slate-600 border-slate-200'
            )}
          >
            {change > 0 ? <ArrowUpRight className="w-3 h-3" /> : change < 0 ? <ArrowDownRight className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
            {change > 0 ? `+${change}%` : `${change}%`}
          </span>
        )}

        {(subtext || changeText) && (
          <span className="text-slate-500 font-medium truncate max-w-[180px]">
            {changeText || subtext}
          </span>
        )}
      </div>
    </div>
  );

  if (href) {
    return <Link href={href}>{CardContent}</Link>;
  }

  return CardContent;
}

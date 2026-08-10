import React from 'react';
import { PackageOpen, AlertCircle, RefreshCw } from 'lucide-react';
import { clsx } from 'clsx';

interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ElementType;
  className?: string;
}

export function EmptyState({
  title = 'Kayıt Bulunamadı',
  description = 'Görüntülenecek veri mevcut değil veya arama kriterlerinize uyan sonuç bulunamadı.',
  action,
  icon: Icon = PackageOpen,
  className,
}: EmptyStateProps) {
  return (
    <div className={clsx('flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-white border border-slate-200 border-dashed rounded-xl', className)}>
      <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse bg-slate-200 rounded', className)} />;
}

export function LoadingState({ message = 'Yükleniyor...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center bg-white border border-slate-200 rounded-xl">
      <RefreshCw className="w-6 h-6 text-slate-600 animate-spin mb-2" />
      <span className="text-xs font-semibold text-slate-600">{message}</span>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Bir Hata Oluştu',
  message = 'Veriler yüklenirken beklenmeyen bir sorun meydana geldi.',
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center bg-rose-50 border border-rose-200 rounded-xl text-rose-800">
      <AlertCircle className="w-8 h-8 text-rose-600 mb-2" />
      <h4 className="text-sm font-bold">{title}</h4>
      <p className="mt-1 text-xs text-rose-600 max-w-md">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-sm transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Yeniden Deneyin</span>
        </button>
      )}
    </div>
  );
}

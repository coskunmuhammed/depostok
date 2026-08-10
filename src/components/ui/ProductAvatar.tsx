'use client';

import React, { useState } from 'react';
import { Package, Barcode, Plus, Minus, MapPin, Zap } from 'lucide-react';
import { clsx } from 'clsx';

export function ProductAvatar({
  src,
  name,
  size = 'md',
}: {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClasses = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
  };

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={clsx('rounded-lg object-cover border border-slate-200 shadow-xs', sizeClasses[size])}
      />
    );
  }

  const initials = name
    ? name
        .split(' ')
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'P';

  return (
    <div
      className={clsx(
        'rounded-lg bg-slate-100 border border-slate-200 text-slate-600 font-bold flex items-center justify-center shadow-xs',
        sizeClasses[size]
      )}
    >
      {initials}
    </div>
  );
}

export function BarcodeInput({
  value,
  onChange,
  onScan,
  placeholder = 'Barkod okutun veya yazın...',
  className,
}: {
  value: string;
  onChange: (val: string) => void;
  onScan?: (code: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (value && onScan) {
        onScan(value);
      }
    }
  };

  return (
    <div className={clsx('relative', className)}>
      <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full text-xs bg-white border border-slate-300 rounded-lg pl-9 pr-14 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
      />
      <button
        type="button"
        onClick={() => value && onScan && onScan(value)}
        className="absolute right-1 top-1/2 -translate-y-1/2 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold px-2 py-1 rounded-md transition-colors"
      >
        OKUT
      </button>
    </div>
  );
}

export function QuantityControl({
  value,
  onChange,
  min = 1,
  max = 99999,
  size = 'md',
}: {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white shadow-xs">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className={clsx(
          'hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent text-slate-700 transition-colors flex items-center justify-center border-r border-slate-200',
          size === 'sm' ? 'w-6 h-6' : 'w-8 h-8'
        )}
      >
        <Minus className="w-3 h-3" />
      </button>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Math.min(max, Math.max(min, parseInt(e.target.value) || min)))}
        className={clsx(
          'text-center font-bold text-slate-900 focus:outline-none bg-transparent',
          size === 'sm' ? 'w-8 text-xs' : 'w-12 text-xs sm:text-sm'
        )}
      />
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className={clsx(
          'hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent text-slate-700 transition-colors flex items-center justify-center border-l border-slate-200',
          size === 'sm' ? 'w-6 h-6' : 'w-8 h-8'
        )}
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

export function LocationBadge({ code, isQuarantine }: { code: string; isQuarantine?: boolean }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded border',
        isQuarantine
          ? 'bg-purple-50 text-purple-700 border-purple-200'
          : 'bg-slate-100 text-slate-700 border-slate-200'
      )}
    >
      <MapPin className="w-3 h-3 text-slate-400" />
      {code}
    </span>
  );
}

export function QuickActionButton({
  label,
  icon: Icon = Zap,
  onClick,
  variant = 'secondary',
}: {
  label: string;
  icon?: React.ElementType;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'inline-flex items-center gap-1.5 font-semibold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer shadow-xs',
        variant === 'primary'
          ? 'bg-slate-900 hover:bg-slate-800 text-white shadow-slate-900/10'
          : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
      )}
    >
      <Icon className="w-4 h-4" />
      <span>{label}</span>
    </button>
  );
}

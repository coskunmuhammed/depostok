import React from 'react';

export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
      {message}
    </div>
  );
}

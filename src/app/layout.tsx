import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Didim Kıyı Export — Depo, Stok & Mağaza Yönetim Sistemi',
  description: 'Didim Kıyı Export için web tabanlı, barkod ve PWA destekli kurumsal stok ve depo yönetim altyapısı.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0284c7',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr">
      <body className="antialiased bg-slate-900 text-slate-100 selection:bg-sky-500 selection:text-white">
        {children}
      </body>
    </html>
  );
}

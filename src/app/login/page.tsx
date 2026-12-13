'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Lock, Mail, Store, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { AvenqFooter, PoweredByAvenqButton } from '@/components/ui/AvenqFooter';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);

  // An empty install has no account to sign in with.
  useEffect(() => {
    fetch('/api/setup')
      .then((res) => res.json())
      .then((body) => setNeedsSetup(body.data?.needed === true))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Giriş başarısız.');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push(data.user.mustChangePassword ? '/change-password' : '/');
        router.refresh();
      }, 800);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Background Glow Accents */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-sky-600/20 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md space-y-8 z-10">
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 shadow-lg shadow-sky-500/25 mb-3">
            <Store className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            DİDİM KIYI EXPORT
          </h1>
          <p className="text-sm text-slate-400 font-medium">
            Depo, Stok, Barkod & Mağaza Yönetim Sistemi
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-6">
          <div className="flex items-center space-x-2 text-xs font-semibold uppercase tracking-wider text-sky-400 bg-sky-950/60 px-3 py-1.5 rounded-lg border border-sky-800/50 w-fit">
            <Shield className="w-3.5 h-3.5" />
            <span>Güvenli Çok Mağazalı Giriş</span>
          </div>

          {error && (
            <div className="flex items-center space-x-3 bg-red-950/60 border border-red-800/50 text-red-300 p-3.5 rounded-xl text-sm animate-shake">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-center space-x-3 bg-emerald-950/60 border border-emerald-800/50 text-emerald-300 p-3.5 rounded-xl text-sm">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-400" />
              <span>Giriş başarılı! Yönlendiriliyorsunuz...</span>
            </div>
          )}

          {needsSetup && (
            <a href="/setup" className="block text-sm font-semibold text-sky-300 bg-sky-950/60 border border-sky-800/50 p-3.5 rounded-xl hover:underline">
              Henüz mağaza yok. İlk kurulumu başlatın.
            </a>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                E-posta Adresi
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-10 pr-4 py-3 text-sm text-slate-100 placeholder-slate-600 transition-colors outline-none"
                  placeholder="ornek@didimkiyi.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Şifre
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-xl pl-10 pr-4 py-3 text-sm text-slate-100 placeholder-slate-600 transition-colors outline-none"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-sky-600/25 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed group cursor-pointer"
            >
              {loading ? (
                <span>Giriş Yapılıyor...</span>
              ) : (
                <>
                  <span>Sisteme Giriş Yap</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="flex flex-col items-center justify-center space-y-2 pt-2">
          <PoweredByAvenqButton />
          <p className="text-center text-xs text-slate-600">
            Didim Kıyı Export © 2026 — Çok mağazalı depo ve stok yönetim sistemi
          </p>
        </div>
      </div>

      {/* Full AVENQ Footer Section */}
      <div className="w-full mt-16">
        <AvenqFooter />
      </div>
    </div>
  );
}

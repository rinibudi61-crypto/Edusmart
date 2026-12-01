import React, { useState } from 'react';
import { Check, Copy, Download, Globe, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton({
  variant = 'compact',
}: {
  variant?: 'compact' | 'banner';
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleAction = async () => {
    if (isInstallable) {
      const outcome = await promptInstall();
      if (outcome !== 'unavailable') return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    if (!appUrl || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && appUrl) {
      try {
        await navigator.share({
          title: 'Aplikasi Manajemen Sekolah — SMA Panca Moral - Cikampek',
          text: 'Buka portal Aplikasi Manajemen Sekolah di browser atau HP Android.',
          url: appUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopyUrl();
  };

  return (
    <>
      {variant === 'banner' ? (
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-brand/10 dark:bg-brand-accent/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Akses di Browser &amp; HP Android
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {isInstallable
                  ? 'Pasang langsung ke layar utama HP Android atau desktop untuk akses cepat layar penuh.'
                  : 'Buka melalui Chrome Android / browser internet atau tambahkan ikon aplikasi ke layar utama HP Anda.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAction}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isInstallable ? <Download className="w-4 h-4 shrink-0" /> : <Smartphone className="w-4 h-4 shrink-0" />}
              <span>{isInstallable ? 'Pasang Aplikasi' : 'Panduan HP Android'}</span>
            </button>
            <button
              type="button"
              onClick={handleNativeShare}
              aria-label="Salin atau bagikan tautan aplikasi"
              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{copied ? 'Tautan Disalin' : 'Bagikan Link'}</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAction}
          aria-label={isInstallable ? 'Pasang aplikasi ke perangkat' : 'Panduan akses HP Android & browser'}
          className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-brand/25 dark:border-brand-light/30 bg-brand/5 dark:bg-brand-accent/15 text-brand dark:text-brand-light hover:bg-brand/10 dark:hover:bg-brand-accent/25 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          {isInstallable ? <Download className="w-3.5 h-3.5 shrink-0" /> : <Smartphone className="w-3.5 h-3.5 shrink-0" />}
          <span className="hidden sm:inline">{isInstallable ? 'Pasang App' : 'Versi Android'}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Akses di HP Android &amp; Browser
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    SMA Panca Moral - Cikampek
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
              <div
                className={`p-3 rounded-xl border ${
                  isAndroid
                    ? 'border-brand/40 bg-brand/5 dark:border-brand-light/40 dark:bg-brand-accent/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                }`}
              >
                <div className="font-semibold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
                  Pasang di HP Android (Google Chrome)
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-400">
                  <li>Buka tautan aplikasi ini di browser <strong>Google Chrome</strong> pada HP Android.</li>
                  <li>Ketuk ikon menu <strong>titik tiga (⋮)</strong> di pojok kanan atas browser.</li>
                  <li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>, lalu tekan <strong>Instal</strong>.</li>
                </ol>
              </div>

              <div
                className={`p-3 rounded-xl border ${
                  isIOS
                    ? 'border-brand/40 bg-brand/5 dark:border-brand-light/40 dark:bg-brand-accent/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                }`}
              >
                <div className="font-semibold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
                  Akses di iPhone (Safari) &amp; Browser Desktop
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Di Safari iPhone/iPad ketuk ikon <strong>Bagikan</strong> lalu pilih <strong>Tambah ke Layar Utama</strong>. Di browser komputer (Chrome / Edge), klik ikon <strong>Instal</strong> pada sisi kanan bilah alamat.
                </p>
              </div>

              {appUrl && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-2">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Tautan Portal Aplikasi
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={appUrl}
                      aria-label="Alamat URL aplikasi"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Disalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

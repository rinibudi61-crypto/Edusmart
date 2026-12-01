import React from 'react';
import { CloudUpload, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

export function OfflineIndicator({
  pendingSyncCount = 0,
}: {
  pendingSyncCount?: number;
}) {
  const isOnline = useOnlineStatus();

  if (isOnline && pendingSyncCount <= 0) return null;

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-16 lg:bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950 shadow-lg text-xs font-medium no-print"
      >
        <WifiOff className="w-4 h-4 shrink-0" />
        <span>
          {pendingSyncCount > 0
            ? `Mode Offline — ${pendingSyncCount} perubahan lokal tersimpan, otomatis tersinkronisasi saat online.`
            : 'Mode Offline — Menampilkan data tersimpan. Perubahan lokal otomatis tersinkronisasi saat online.'}
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-brand text-white shadow-lg text-xs font-medium no-print"
    >
      <CloudUpload className="w-4 h-4 shrink-0" />
      <span>Menyinkronkan {pendingSyncCount} data perubahan offline ke server sekolah...</span>
    </div>
  );
}

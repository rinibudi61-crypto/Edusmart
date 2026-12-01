import React from 'react';
import { Menu } from 'lucide-react';
import { ModuleKey } from '../types/edusmart.ts';
import { NAV_ITEMS } from './Sidebar.tsx';

const MOBILE_PRIORITY_KEYS: ModuleKey[] = [
  'dashboard',
  'parent_portal',
  'academics',
  'attendance',
  'elearning',
  'finance',
  'students',
  'help_center',
];

const SHORT_LABELS: Partial<Record<ModuleKey, string>> = {
  dashboard: 'Beranda',
  parent_portal: 'Wali Murid',
  academics: 'Akademik',
  attendance: 'Absensi',
  elearning: 'Belajar',
  finance: 'Keuangan',
  students: 'Siswa',
  help_center: 'Bantuan',
};

export function MobileBottomNav({
  activeModule,
  allowedModules,
  onSelectModule,
  onOpenSidebar,
}: {
  activeModule: ModuleKey;
  allowedModules: ModuleKey[];
  onSelectModule: (key: ModuleKey) => void;
  onOpenSidebar: () => void;
}) {
  const quickKeys = MOBILE_PRIORITY_KEYS.filter((k) => allowedModules.includes(k)).slice(0, 4);
  const quickItems = quickKeys
    .map((key) => NAV_ITEMS.find((item) => item.key === key))
    .filter((item): item is (typeof NAV_ITEMS)[number] => Boolean(item));

  return (
    <nav
      aria-label="Navigasi cepat seluler"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe no-print"
    >
      <div className="flex items-center justify-around h-13 px-1">
        {quickItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectModule(item.key)}
              className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 px-1 rounded-lg transition-colors cursor-pointer ${
                isActive
                  ? 'text-brand dark:text-brand-light font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4.5 h-4.5 shrink-0" />
              <span className="text-[10px] leading-tight whitespace-nowrap truncate max-w-[72px]">
                {SHORT_LABELS[item.key] || item.label}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenSidebar}
          className="min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 px-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          aria-label="Buka semua menu"
        >
          <Menu className="w-4.5 h-4.5 shrink-0" />
          <span className="text-[10px] leading-tight whitespace-nowrap">Menu</span>
        </button>
      </div>
    </nav>
  );
}

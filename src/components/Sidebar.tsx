import React from 'react';
import {
  LayoutDashboard, Users, UserCheck, CalendarDays, ClipboardCheck,
  MonitorPlay, Award, Wallet, BookOpen, Package, UserPlus,
  Trophy, Megaphone, FileBarChart2, Home, HelpCircle, Settings, X, GraduationCap,
} from 'lucide-react';
import { ModuleKey, UserRole, ROLE_LABELS, SchoolLevel } from '../types/edusmart.ts';
import { getSchoolUnitConfig } from '../lib/schoolUnits.ts';
import { UnitSwitcher } from './UnitSwitcher.tsx';

interface NavItem {
  key: ModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard, group: 'Ringkasan' },
  { key: 'parent_portal', label: 'Portal Orang Tua', icon: Home, group: 'Ringkasan' },
  { key: 'students', label: 'Data Siswa', icon: Users, group: 'Kesiswaan & SDM' },
  { key: 'employees', label: 'Guru & Pegawai', icon: UserCheck, group: 'Kesiswaan & SDM' },
  { key: 'ppdb', label: 'PPDB Online', icon: UserPlus, group: 'Kesiswaan & SDM' },
  { key: 'alumni', label: 'Manajemen Alumni', icon: GraduationCap, group: 'Kesiswaan & SDM' },
  { key: 'academics', label: 'Kelas, Mapel & Jadwal', icon: CalendarDays, group: 'Akademik & Belajar' },
  { key: 'attendance', label: 'Absensi Digital', icon: ClipboardCheck, group: 'Akademik & Belajar' },
  { key: 'elearning', label: 'E-Learning & CBT', icon: MonitorPlay, group: 'Akademik & Belajar' },
  { key: 'grades', label: 'Nilai & Rapor', icon: Award, group: 'Akademik & Belajar' },
  { key: 'extracurricular', label: 'Ekstrakurikuler', icon: Trophy, group: 'Akademik & Belajar' },
  { key: 'finance', label: 'Keuangan & SPP', icon: Wallet, group: 'Keuangan & Sarpras' },
  { key: 'library', label: 'Perpustakaan', icon: BookOpen, group: 'Keuangan & Sarpras' },
  { key: 'inventory', label: 'Inventaris Sekolah', icon: Package, group: 'Keuangan & Sarpras' },
  { key: 'communication', label: 'Komunikasi & Agenda', icon: Megaphone, group: 'Layanan & Sistem' },
  { key: 'reports', label: 'Pusat Laporan', icon: FileBarChart2, group: 'Layanan & Sistem' },
  { key: 'help_center', label: 'Pusat Bantuan & FAQ', icon: HelpCircle, group: 'Layanan & Sistem' },
  { key: 'settings', label: 'Pengaturan & Keamanan', icon: Settings, group: 'Layanan & Sistem' },
];

export function Sidebar({
  activeModule,
  allowedModules,
  activeRole,
  schoolName,
  npsn,
  logoUrl,
  activeSchoolLevel,
  mobileOpen,
  onSelectModule,
  onSwitchSchoolLevel,
  onCloseMobile,
}: {
  activeModule: ModuleKey;
  allowedModules: ModuleKey[];
  activeRole: UserRole;
  schoolName: string;
  npsn?: string;
  logoUrl?: string;
  activeSchoolLevel: SchoolLevel;
  mobileOpen: boolean;
  onSelectModule: (key: ModuleKey) => void;
  onSwitchSchoolLevel: (level: SchoolLevel) => void;
  onCloseMobile: () => void;
}) {
  const unitConfig = getSchoolUnitConfig(activeSchoolLevel);
  const resolvedLogo = logoUrl || unitConfig.defaultLogoPath;
  const visibleItems = NAV_ITEMS.filter((item) => allowedModules.includes(item.key));
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));

  const content = (
    <div className="flex flex-col h-full bg-brand text-white w-64 shrink-0 border-r border-black/15">
      {/* Brand with School Logo */}
      <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={resolvedLogo}
            alt={`Logo ${schoolName}`}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src !== window.location.origin + unitConfig.defaultLogoPath) {
                target.src = unitConfig.defaultLogoPath;
              }
            }}
            className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-white/20 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate">
              {schoolName || unitConfig.defaultSchoolName}
            </div>
            <div className="text-[11px] text-white/75 truncate font-mono tabular-nums">
              {unitConfig.shortLabel} · NPSN {npsn || unitConfig.defaultNpsn}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-white/75 hover:text-white rounded-md cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Unit Switcher (SD / SMP / SMA / SMK) */}
      <UnitSwitcher
        activeLevel={activeSchoolLevel}
        onSelectLevel={(next) => {
          onSwitchSchoolLevel(next);
          onCloseMobile();
        }}
        variant="sidebar"
      />

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((grp) => (
          <div key={grp}>
            <div className="px-3 mb-1.5 text-[11px] font-medium text-white/60">
              {grp}
            </div>
            <div className="space-y-0.5">
              {visibleItems
                .filter((i) => i.group === grp)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onSelectModule(item.key);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer ${
                        active
                          ? 'bg-white text-brand'
                          : 'text-white/85 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      {/* Role Footer */}
      <div className="px-4 py-3 border-t border-white/10 text-xs text-white/80">
        <div className="text-[11px] text-white/60">Peran Aktif</div>
        <div className="font-medium truncate mt-0.5">{ROLE_LABELS[activeRole]}</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex no-print">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onCloseMobile} />
          <div className="relative z-10 flex h-full">{content}</div>
        </div>
      )}
    </>
  );
}

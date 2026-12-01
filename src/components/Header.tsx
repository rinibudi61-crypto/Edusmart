import React, { useState } from 'react';
import { Menu, Moon, Sun, Bell, LogOut, UserCog, ChevronDown } from 'lucide-react';
import {
  ALL_ROLES, Announcement, ModuleKey, ROLE_LABELS, UserProfile, UserRole,
} from '../types/edusmart.ts';
import { NAV_ITEMS } from './Sidebar.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export function Header({
  activeModule,
  userProfile,
  actualRole,
  simulatedRole,
  announcements,
  schoolName,
  logoUrl,
  darkMode,
  onToggleDark,
  onOpenMobile,
  onChangeSimulatedRole,
  onOpenProfileModal,
  onLogout,
  onNavigateModule,
}: {
  activeModule: ModuleKey;
  userProfile: UserProfile;
  actualRole: UserRole;
  simulatedRole: UserRole;
  announcements: Announcement[];
  schoolName?: string;
  logoUrl?: string;
  darkMode: boolean;
  onToggleDark: () => void;
  onOpenMobile: () => void;
  onChangeSimulatedRole: (role: UserRole) => void;
  onOpenProfileModal: () => void;
  onLogout: () => void;
  onNavigateModule: (mod: ModuleKey) => void;
}) {
  const [showNotif, setShowNotif] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.key === activeModule);
  const canSimulateRoles = actualRole === 'super_admin' || actualRole === 'admin_sekolah';

  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-2 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 no-print">
      {/* Left: Mobile toggle + School Logo + Breadcrumb */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-4 h-4" />
        </button>
        {logoUrl && (
          <img
            src={logoUrl}
            alt={`Logo ${schoolName || 'Sekolah'}`}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.includes('Logo_SMA_f6269605.jfif')) {
                target.src = '/assets/aistudio/Logo_SMA_f6269605.jfif';
              }
            }}
            className="w-9 h-9 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
          />
        )}
        <div className="min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <span className="truncate font-medium text-slate-700 dark:text-slate-300">
              {schoolName || 'Aplikasi Manajemen Sekolah'}
            </span>
            <span>/</span>
            <span className="truncate">{currentNav?.group || 'Sistem'}</span>
          </div>
          <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
            {currentNav?.label || 'Dashboard'}
          </h1>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {canSimulateRoles && (
          <div className="hidden md:flex items-center gap-2">
            <label htmlFor="role-preview" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Tampilan Peran:
            </label>
            <select
              id="role-preview"
              value={simulatedRole}
              onChange={(e) => onChangeSimulatedRole(e.target.value as UserRole)}
              className="text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* PWA / Android Install */}
        <PWAInstallButton variant="compact" />

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotif(!showNotif);
              setShowProfileMenu(false);
            }}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 relative cursor-pointer"
            aria-label="Notifikasi sekolah"
          >
            <Bell className="w-4 h-4" />
            {announcements.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-brand dark:bg-brand-accent text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {Math.min(announcements.length, 9)}
              </span>
            )}
          </button>
          {showNotif && (
            <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-4 z-40">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Pengumuman & Notifikasi</h3>
                <button
                  onClick={() => {
                    setShowNotif(false);
                    onNavigateModule('communication');
                  }}
                  className="text-xs text-brand dark:text-brand-light hover:underline"
                >
                  Lihat Semua
                </button>
              </div>
              {announcements.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Belum ada notifikasi baru.</p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto">
                  {announcements.slice(0, 4).map((ann) => (
                    <div
                      key={ann.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800"
                    >
                      <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-1">
                        {ann.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {ann.type} · {ann.audience} · {ann.eventDate || 'Terbaru'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dark mode */}
        <button
          onClick={onToggleDark}
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Ubah mode gelap"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowNotif(false);
            }}
            className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <img
              src={userProfile.photoUrl || '/src/assets/images/avatar_principal_portrait_1795956955869.jpg'}
              alt={userProfile.displayName}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md object-cover bg-slate-200"
            />
            <div className="hidden sm:block text-left max-w-[140px]">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {userProfile.displayName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {ROLE_LABELS[actualRole]}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-2 z-40">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {userProfile.displayName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {userProfile.email}
                </div>
              </div>
              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  onOpenProfileModal();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <UserCog className="w-4 h-4" />
                Ubah Profil & Keamanan Akun
              </button>
              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar dari Sistem
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

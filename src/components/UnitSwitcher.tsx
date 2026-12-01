import React from 'react';
import { ExternalLink, Layers } from 'lucide-react';
import {
  ALL_SCHOOL_LEVELS,
  buildUnitUrl,
  getSchoolUnitConfig,
  SCHOOL_UNIT_CONFIGS,
} from '../lib/schoolUnits.ts';
import type { SchoolLevel } from '../types/edusmart.ts';

export function UnitSwitcher({
  activeLevel,
  onSelectLevel,
  variant = 'sidebar',
}: {
  activeLevel: SchoolLevel;
  onSelectLevel: (level: SchoolLevel) => void;
  variant?: 'sidebar' | 'portal';
}) {
  const activeUnit = getSchoolUnitConfig(activeLevel);
  const isStandalonePwa =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true);

  if (variant === 'portal') {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
            Pilih Aplikasi Unit Jenjang Sekolah
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Data terpisah per jenjang
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ALL_SCHOOL_LEVELS.map((lvl) => {
            const cfg = SCHOOL_UNIT_CONFIGS[lvl];
            const isSelected = lvl === activeLevel;
            return (
              <div
                key={lvl}
                className={`rounded-lg border p-2.5 transition-colors flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'border-brand bg-brand/5 dark:bg-brand/15 dark:border-brand-light'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLevel(lvl)}
                  className="text-left w-full cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-bold ${
                        isSelected
                          ? 'text-brand dark:text-brand-light'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {cfg.shortLabel}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {cfg.gradeRangeLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5 font-medium">
                    {cfg.defaultSchoolName}
                  </div>
                </button>
                <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-[10px]">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isSelected ? 'Aktif' : 'Pilih'}
                  </span>
                  {isStandalonePwa ? (
                    <button
                      type="button"
                      onClick={() => onSelectLevel(lvl)}
                      className="inline-flex items-center gap-1 text-brand dark:text-brand-light hover:underline font-medium whitespace-nowrap cursor-pointer"
                    >
                      Buka Unit
                    </button>
                  ) : (
                    <a
                      href={buildUnitUrl(lvl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-brand dark:text-brand-light hover:underline font-medium whitespace-nowrap"
                      title={`Buka aplikasi ${cfg.appTitle} di tab baru`}
                    >
                      Tab Baru <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-2.5 border-b border-white/10 space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px] text-white/70">
        <span className="truncate font-medium">Unit Aplikasi Terpisah</span>
        {!isStandalonePwa && (
          <a
            href={buildUnitUrl(activeLevel)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-white/80 hover:text-white whitespace-nowrap shrink-0"
            title={`Buka ${activeUnit.appTitle} di tab terpisah`}
          >
            Tab Baru <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-black/20">
        {ALL_SCHOOL_LEVELS.map((lvl) => {
          const isSelected = lvl === activeLevel;
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => onSelectLevel(lvl)}
              className={`py-1 px-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-white text-brand shadow-sm'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
              title={`Beralih ke aplikasi ${SCHOOL_UNIT_CONFIGS[lvl].appTitle}`}
            >
              {lvl}
            </button>
          );
        })}
      </div>
      <div className="text-[11px] text-white/75 truncate">
        {activeUnit.shortLabel} · {activeUnit.gradeRangeLabel}
      </div>
    </div>
  );
}

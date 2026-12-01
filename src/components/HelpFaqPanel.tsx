import React, { useEffect, useMemo, useState } from 'react';
import {
  HelpCircle,
  Search,
  ChevronDown,
  ChevronUp,
  ThumbsUp,
  ArrowUpRight,
  RefreshCw,
  BookOpenCheck,
  Phone,
  Mail,
} from 'lucide-react';
import {
  HELP_FAQ_CATEGORIES,
  HelpFaq,
  ModuleKey,
  SchoolSettings,
  UserRole,
} from '../types/edusmart.ts';
import {
  fetchHelpFaqs,
  filterHelpFaqs,
  markHelpFaqHelpful,
} from '../lib/helpCenterData.ts';
import { NAV_ITEMS } from './Sidebar.tsx';

export function HelpFaqPanel({
  helpFaqs,
  activeRole,
  settings,
  allowedModules,
  onNavigate,
  onRefreshHelpFaqs,
  notify,
  maxItems = 5,
}: {
  helpFaqs: HelpFaq[];
  activeRole: UserRole;
  settings: SchoolSettings | null;
  allowedModules?: ModuleKey[];
  onNavigate?: (mod: ModuleKey) => void;
  onRefreshHelpFaqs?: () => Promise<void>;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
  maxItems?: number;
}) {
  const [localFaqs, setLocalFaqs] = useState<HelpFaq[]>(helpFaqs);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('Semua');
  const [expandedId, setExpandedId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [votingId, setVotingId] = useState<string>('');

  useEffect(() => {
    setLocalFaqs(helpFaqs);
  }, [helpFaqs]);

  useEffect(() => {
    if (helpFaqs.length > 0) return;
    let active = true;
    setLoading(true);
    fetchHelpFaqs()
      .then((res) => {
        if (active && res.length > 0) {
          setLocalFaqs(res);
        }
      })
      .catch(() => {
        // Silent fallback if restricted
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [helpFaqs.length]);

  const defaultAudience =
    activeRole === 'orang_tua'
      ? 'Orang Tua'
      : activeRole === 'siswa'
      ? 'Siswa'
      : 'Semua Peran';

  const filteredFaqs = useMemo(
    () =>
      filterHelpFaqs(localFaqs, {
        search,
        category,
        audience: defaultAudience,
        includeUnpublished: false,
        activeRole,
      }),
    [localFaqs, search, category, defaultAudience, activeRole]
  );

  const visibleFaqs = filteredFaqs.slice(0, maxItems);

  useEffect(() => {
    if (!expandedId && visibleFaqs.length > 0 && visibleFaqs[0].id) {
      setExpandedId(visibleFaqs[0].id);
    }
  }, [expandedId, visibleFaqs]);

  const handleSync = async () => {
    setLoading(true);
    try {
      if (onRefreshHelpFaqs) {
        await onRefreshHelpFaqs();
      } else {
        const fresh = await fetchHelpFaqs();
        setLocalFaqs(fresh);
      }
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'Gagal memuat FAQ dari Firebase.');
    } finally {
      setLoading(false);
    }
  };

  const handleVoteHelpful = async (faq: HelpFaq) => {
    if (!faq.id || votedIds[faq.id] || votingId === faq.id) return;
    setVotingId(faq.id);
    try {
      await markHelpFaqHelpful(faq.id);
      setVotedIds((prev) => ({ ...prev, [faq.id!]: true }));
      setLocalFaqs((prev) =>
        prev.map((item) =>
          item.id === faq.id
            ? { ...item, helpfulCount: Number(item.helpfulCount || 0) + 1 }
            : item
        )
      );
      notify?.('success', 'Terima kasih! Masukan Anda tersimpan.');
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'Gagal menyimpan penilaian FAQ.');
    } finally {
      setVotingId('');
    }
  };

  const roleHeading =
    activeRole === 'orang_tua'
      ? 'Pusat Bantuan & Panduan Orang Tua'
      : activeRole === 'siswa'
      ? 'Pusat Bantuan & Panduan Siswa'
      : 'Pusat Bantuan & FAQ Pengguna';

  const canOpenFullCenter =
    Boolean(onNavigate) && (!allowedModules || allowedModules.includes('help_center'));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              {roleHeading}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Panduan cepat penggunaan sistem yang tersinkronisasi langsung dengan database sekolah.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleSync()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          {canOpenFullCenter && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('help_center')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
            >
              <BookOpenCheck className="w-3.5 h-3.5" />
              Buka Pusat Bantuan ({filteredFaqs.length})
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter cepat */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pertanyaan (mis. rapor, SPP, tugas, kuis, tautkan anak)..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="Semua">Semua Kategori Panduan</option>
          {HELP_FAQ_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Daftar FAQ Accordion */}
      {loading && visibleFaqs.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">
          Memuat panduan Pusat Bantuan dari Firebase...
        </div>
      ) : visibleFaqs.length === 0 ? (
        <div className="p-6 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-1.5">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Belum ada panduan yang sesuai dengan pencarian Anda.
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Coba kata kunci lain atau hubungi layanan Tata Usaha sekolah melalui kontak di bawah.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {visibleFaqs.map((faq) => {
            const isOpen = expandedId === faq.id;
            const relatedNav = NAV_ITEMS.find((n) => n.key === faq.relatedModule);
            const canJumpToRelated =
              Boolean(onNavigate) &&
              Boolean(faq.relatedModule) &&
              (!allowedModules || allowedModules.includes(faq.relatedModule as ModuleKey));

            return (
              <div key={faq.id} className="bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? '' : faq.id || '')}
                  className="w-full px-4 py-3.5 flex items-start justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      {faq.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {faq.category} · Sasaran: {faq.targetRole}
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-3 bg-slate-50/60 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {faq.answer}
                    </p>

                    {Array.isArray(faq.steps) && faq.steps.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                          Langkah-langkah:
                        </div>
                        <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300">
                          {faq.steps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                      <button
                        type="button"
                        disabled={!faq.id || Boolean(votedIds[faq.id]) || votingId === faq.id}
                        onClick={() => void handleVoteHelpful(faq)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                          faq.id && votedIds[faq.id]
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" />
                        {faq.id && votedIds[faq.id] ? 'Terbantu' : 'Membantu'} ({faq.helpfulCount || 0})
                      </button>

                      {canJumpToRelated && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate(faq.relatedModule as ModuleKey)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand dark:text-brand-light hover:underline cursor-pointer"
                        >
                          Buka {relatedNav?.label || 'Menu Terkait'}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Kontak Bantuan Sekolah */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        <span>
          Butuh bantuan lebih lanjut? Hubungi layanan Tata Usaha {settings?.schoolName || 'Sekolah'}.
        </span>
        <div className="flex flex-wrap items-center gap-4">
          {settings?.phone && (
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5" /> {settings.phone}
            </span>
          )}
          {settings?.email && (
            <span className="inline-flex items-center gap-1">
              <Mail className="w-3.5 h-3.5" /> {settings.email}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

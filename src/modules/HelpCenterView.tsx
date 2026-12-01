import React, { useEffect, useMemo, useState } from 'react';
import {
  HelpCircle,
  Search,
  ChevronDown,
  ChevronUp,
  ThumbsUp,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  ArrowUpRight,
  Phone,
  Mail,
  X,
  BookOpenCheck,
  Sparkles,
} from 'lucide-react';
import {
  HELP_FAQ_CATEGORIES,
  HelpFaq,
  HelpFaqAudience,
  HelpFaqCategory,
  ModuleKey,
  SchoolSettings,
  UserProfile,
  UserRole,
} from '../types/edusmart.ts';
import {
  fetchHelpFaqs,
  filterHelpFaqs,
  markHelpFaqHelpful,
  removeHelpFaq,
  saveHelpFaq,
  seedDefaultHelpFaqs,
} from '../lib/helpCenterData.ts';
import { NAV_ITEMS } from '../components/Sidebar.tsx';

const AUDIENCE_TABS: { id: string; label: string }[] = [
  { id: 'Semua Peran', label: 'Semua Panduan' },
  { id: 'Orang Tua', label: 'Untuk Orang Tua' },
  { id: 'Siswa', label: 'Untuk Siswa' },
  { id: 'Umum', label: 'Umum & Akun' },
];

export function HelpCenterView({
  helpFaqs,
  activeRole,
  userProfile,
  settings,
  allowedModules,
  canWrite,
  onNavigate,
  onRefresh,
  notify,
}: {
  helpFaqs: HelpFaq[];
  activeRole: UserRole;
  userProfile: UserProfile;
  settings: SchoolSettings | null;
  allowedModules: ModuleKey[];
  canWrite: boolean;
  onNavigate: (mod: ModuleKey) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const isStaffManager =
    canWrite &&
    activeRole !== 'siswa' &&
    activeRole !== 'orang_tua';

  const [localFaqs, setLocalFaqs] = useState<HelpFaq[]>(helpFaqs);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [audienceFilter, setAudienceFilter] = useState<string>(() =>
    activeRole === 'orang_tua'
      ? 'Orang Tua'
      : activeRole === 'siswa'
      ? 'Siswa'
      : 'Semua Peran'
  );
  const [expandedId, setExpandedId] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);
  const [seedingFaqs, setSeedingFaqs] = useState(false);
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [votingId, setVotingId] = useState('');

  // Modal state for Staff/Admin FAQ CRUD
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<HelpFaqCategory>('Memulai & Akun');
  const [formTargetRole, setFormTargetRole] = useState<HelpFaqAudience>('Semua');
  const [formAnswer, setFormAnswer] = useState('');
  const [formStepsText, setFormStepsText] = useState('');
  const [formRelatedModule, setFormRelatedModule] = useState('parent_portal');
  const [formSortOrder, setFormSortOrder] = useState(10);
  const [formPublished, setFormPublished] = useState(true);

  useEffect(() => {
    setLocalFaqs(helpFaqs);
  }, [helpFaqs]);

  useEffect(() => {
    if (activeRole === 'orang_tua') {
      setAudienceFilter('Orang Tua');
    } else if (activeRole === 'siswa') {
      setAudienceFilter('Siswa');
    }
  }, [activeRole]);

  const filteredFaqs = useMemo(
    () =>
      filterHelpFaqs(localFaqs, {
        search,
        category,
        audience: audienceFilter,
        includeUnpublished: isStaffManager,
        activeRole,
      }),
    [localFaqs, search, category, audienceFilter, isStaffManager, activeRole]
  );

  useEffect(() => {
    if (!expandedId && filteredFaqs.length > 0 && filteredFaqs[0].id) {
      setExpandedId(filteredFaqs[0].id);
    }
  }, [expandedId, filteredFaqs]);

  const handleSyncFromFirebase = async () => {
    setRefreshing(true);
    try {
      const fresh = await fetchHelpFaqs();
      setLocalFaqs(fresh);
      await onRefresh();
      notify('success', `Berhasil memuat ${fresh.length} artikel FAQ dari Firebase.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat FAQ dari Firebase.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (!isStaffManager) return;
    setSeedingFaqs(true);
    try {
      const added = await seedDefaultHelpFaqs(localFaqs);
      const fresh = await fetchHelpFaqs();
      setLocalFaqs(fresh);
      await onRefresh();
      notify(
        added > 0 ? 'success' : 'info',
        added > 0
          ? `Berhasil menambahkan ${added} panduan FAQ bawaan ke Firebase.`
          : 'Semua panduan FAQ bawaan sudah tersedia di Firebase.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat panduan bawaan.');
    } finally {
      setSeedingFaqs(false);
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
      notify('success', 'Terima kasih! Penilaian Anda tercatat di Firebase.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan penilaian FAQ.');
    } finally {
      setVotingId('');
    }
  };

  const openCreateModal = () => {
    setEditingId(undefined);
    setFormTitle('');
    setFormCategory('Memulai & Akun');
    setFormTargetRole('Orang Tua');
    setFormAnswer('');
    setFormStepsText('');
    setFormRelatedModule('parent_portal');
    setFormSortOrder((localFaqs.length || 0) + 1);
    setFormPublished(true);
    setModalOpen(true);
  };

  const openEditModal = (faq: HelpFaq) => {
    setEditingId(faq.id);
    setFormTitle(faq.title);
    setFormCategory(faq.category);
    setFormTargetRole(faq.targetRole);
    setFormAnswer(faq.answer);
    setFormStepsText(Array.isArray(faq.steps) ? faq.steps.join('\n') : '');
    setFormRelatedModule(faq.relatedModule || '');
    setFormSortOrder(Number(faq.sortOrder || 0));
    setFormPublished(Boolean(faq.isPublished));
    setModalOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const steps = formStepsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      await saveHelpFaq(
        {
          id: editingId,
          title: formTitle,
          answer: formAnswer,
          category: formCategory,
          targetRole: formTargetRole,
          steps,
          relatedModule: formRelatedModule,
          sortOrder: formSortOrder,
          isPublished: formPublished,
        },
        userProfile
      );
      const fresh = await fetchHelpFaqs();
      setLocalFaqs(fresh);
      await onRefresh();
      setModalOpen(false);
      notify(
        'success',
        editingId ? 'Artikel FAQ berhasil diperbarui.' : 'Artikel FAQ baru berhasil ditambahkan ke Firebase.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan artikel FAQ.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFaq = async (faq: HelpFaq) => {
    if (!isStaffManager || !faq.id) return;
    try {
      await removeHelpFaq(faq, userProfile);
      const fresh = await fetchHelpFaqs();
      setLocalFaqs(fresh);
      await onRefresh();
      notify('success', `Artikel "${faq.title}" berhasil dihapus.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus artikel FAQ.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-brand-secondary dark:text-brand-light">
              Pusat Bantuan &amp; FAQ Interaktif · {settings?.schoolName || 'Aplikasi Manajemen Sekolah'}
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              Panduan Penggunaan Sistem untuk Orang Tua &amp; Siswa
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Temukan jawaban langkah demi langkah mengenai pemantauan nilai rapor, tagihan SPP, absensi, tugas E-Learning, hingga keamanan akun yang tersimpan langsung di Firebase.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleSyncFromFirebase()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Menyinkronkan...' : 'Segarkan Firebase'}
          </button>

          {isStaffManager && (
            <>
              <button
                type="button"
                disabled={seedingFaqs}
                onClick={() => void handleSeedDefaults()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seedingFaqs ? 'Memuat...' : 'Muat Panduan Bawaan'}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Artikel FAQ
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter & Pencarian */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
            {AUDIENCE_TABS.map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setAudienceFilter(tabItem.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  audienceFilter === tabItem.id
                    ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            Menampilkan <strong className="text-slate-900 dark:text-white">{filteredFaqs.length}</strong> panduan
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik topik yang dicari (contoh: rapor, SPP, tugas, kuis CBT, lupa sandi)..."
              className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="Semua">Semua Kategori Topik</option>
            {HELP_FAQ_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Daftar Artikel FAQ */}
      {filteredFaqs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <HelpCircle className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Belum ada panduan FAQ yang cocok di Firebase
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {localFaqs.length === 0
              ? 'Koleksi panduan bantuan di Firestore masih kosong. Admin atau Staff Tata Usaha dapat memuat panduan bawaan atau menambahkan artikel baru.'
              : 'Coba ubah filter peran, pilih kategori Semua, atau bersihkan kata kunci pencarian.'}
          </p>
          {isStaffManager && localFaqs.length === 0 && (
            <button
              type="button"
              disabled={seedingFaqs}
              onClick={() => void handleSeedDefaults()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Muat 10 Panduan FAQ Bawaan ke Firestore
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredFaqs.map((faq) => {
            const isOpen = expandedId === faq.id;
            const relatedNav = NAV_ITEMS.find((n) => n.key === faq.relatedModule);
            const canJump =
              Boolean(faq.relatedModule) &&
              allowedModules.includes(faq.relatedModule as ModuleKey);

            return (
              <div
                key={faq.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-4 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? '' : faq.id || '')}
                    className="flex-1 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-brand dark:text-brand-light mb-1">
                      <span>{faq.category}</span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Sasaran: {faq.targetRole}
                      </span>
                      {!faq.isPublished && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            Draft (Tersembunyi dari Siswa/Ortu)
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                      {faq.title}
                    </h3>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isStaffManager && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(faq)}
                          title="Edit panduan"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFaq(faq)}
                          title="Hapus panduan"
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? '' : faq.id || '')}
                      aria-label={isOpen ? 'Tutup jawaban' : 'Buka jawaban'}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 space-y-4 text-xs sm:text-sm">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {faq.answer}
                    </p>

                    {Array.isArray(faq.steps) && faq.steps.length > 0 && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          Panduan Langkah demi Langkah
                        </div>
                        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {faq.steps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        disabled={!faq.id || Boolean(votedIds[faq.id]) || votingId === faq.id}
                        onClick={() => void handleVoteHelpful(faq)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                          faq.id && votedIds[faq.id]
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        {faq.id && votedIds[faq.id] ? 'Terima kasih, terbantu' : 'Apakah panduan ini membantu?'} ({faq.helpfulCount || 0})
                      </button>

                      {canJump && (
                        <button
                          type="button"
                          onClick={() => onNavigate(faq.relatedModule as ModuleKey)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand/10 dark:bg-brand/20 text-brand dark:text-brand-light text-xs font-semibold hover:bg-brand/15 cursor-pointer"
                        >
                          Buka Modul {relatedNav?.label || faq.relatedModule}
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

      {/* Layanan Bantuan Sekolah */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            Masih Memerlukan Bantuan Operator atau Wali Kelas?
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Jika Anda mengalami kendala akun, penautan data siswa, atau pembayaran SPP, hubungi Tata Usaha {settings?.schoolName || 'Sekolah'} pada jam operasional ({settings?.schoolHours || '07:00 - 15:15 WIB'}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
          {settings?.phone && (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <Phone className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
              <span className="font-mono">{settings.phone}</span>
            </div>
          )}
          {settings?.email && (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <Mail className="w-3.5 h-3.5 text-brand dark:text-brand-light" />
              <span>{settings.email}</span>
            </div>
          )}
        </div>
      </div>

      {/* Modal Tambah / Edit FAQ untuk Staff & Admin */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveFaq}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                  {editingId ? 'Edit Artikel Pusat Bantuan' : 'Tambah Artikel Pusat Bantuan Baru'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Panduan ini akan langsung tersimpan di Firebase dan tampil pada dashboard Orang Tua / Siswa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Pertanyaan / Judul Panduan</label>
              <input
                required
                maxLength={160}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Contoh: Bagaimana cara mengunduh rapor anak semester ini?"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Kategori Topik</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as HelpFaqCategory)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {HELP_FAQ_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Sasaran Pengguna</label>
                <select
                  value={formTargetRole}
                  onChange={(e) => setFormTargetRole(e.target.value as HelpFaqAudience)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Orang Tua">Orang Tua</option>
                  <option value="Siswa">Siswa</option>
                  <option value="Semua">Semua (Orang Tua &amp; Siswa)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Urutan Tampil</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={formSortOrder}
                  onChange={(e) => setFormSortOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Tautan Modul Terkait (Opsional)</label>
              <select
                value={formRelatedModule}
                onChange={(e) => setFormRelatedModule(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">-- Tidak Ada Pintasan Modul --</option>
                {NAV_ITEMS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label} ({item.key})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Penjelasan Ringkas</label>
              <textarea
                required
                rows={3}
                maxLength={1500}
                value={formAnswer}
                onChange={(e) => setFormAnswer(e.target.value)}
                placeholder="Tuliskan penjelasan singkat dan mudah dipahami untuk pengguna baru..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Langkah-langkah Panduan (1 baris per langkah, maksimal 10 langkah)
              </label>
              <textarea
                rows={4}
                value={formStepsText}
                onChange={(e) => setFormStepsText(e.target.value)}
                placeholder={'Buka menu Portal Orang Tua.\nPilih nama anak pada daftar.\nKlik tombol Lihat & Cetak Rapor.'}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={formPublished}
                onChange={(e) => setFormPublished(e.target.checked)}
              />
              <span>Publikasikan panduan ini agar langsung terlihat oleh Orang Tua dan Siswa</span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-50 text-white cursor-pointer"
              >
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan ke Firebase'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

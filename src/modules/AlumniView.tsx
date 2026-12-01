import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  GraduationCap,
  Lock,
  MapPin,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import {
  AlumniActivityStatus,
  AlumniDiscussionGroup,
  AlumniDiscussionPost,
  AlumniPollVote,
  AlumniRecord,
  AlumniReunionPoll,
  ROLE_LABELS,
  SchoolSettings,
  Student,
  UserProfile,
} from '../types/edusmart.ts';
import {
  createDocument,
  db,
  deleteDocument,
  generateSafeId,
  getActiveSchoolId,
  handleFirestoreError,
  OperationType,
  recordAuditLog,
  serverTimestamp,
  updateDocument,
} from '../lib/firebase.ts';
import { exportToExcelCSV } from '../lib/exportUtils.ts';
import type { SchoolUnitConfig } from '../lib/schoolUnits.ts';

const ACTIVITY_OPTIONS: AlumniActivityStatus[] = [
  'Kuliah',
  'Bekerja',
  'Wirausaha',
  'Studi & Kerja',
  'Mencari Peluang',
];

const GROUP_CATEGORIES: AlumniDiscussionGroup['category'][] = [
  'Forum Angkatan',
  'Karier & Kampus',
  'Reuni & Acara',
  'Umum',
];

const POST_TYPES: AlumniDiscussionPost['postType'][] = [
  'Diskusi',
  'Lowongan & Info',
  'Pengumuman Reuni',
];

const POLL_TOPICS: AlumniReunionPoll['eventTopic'][] = [
  'Tanggal Acara',
  'Lokasi Reuni',
  'Konsep Kegiatan',
  'Iuran & Konsumsi',
];

function formatShortDate(val: unknown): string {
  if (!val) return 'Baru saja';
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    if (!Number.isNaN(ms)) {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(ms));
    }
    return val;
  }
  if (typeof val === 'object' && val !== null) {
    const ts = val as { toDate?: () => Date; seconds?: number };
    const date =
      typeof ts.toDate === 'function'
        ? ts.toDate()
        : typeof ts.seconds === 'number'
        ? new Date(ts.seconds * 1000)
        : null;
    if (date) {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(date);
    }
  }
  return 'Baru saja';
}

export function AlumniView({
  alumniRecords,
  alumniGroups,
  alumniPosts,
  alumniPolls,
  alumniPollVotes,
  students,
  settings,
  unitConfig,
  userProfile,
  canWrite,
  onRefresh,
  notify,
}: {
  alumniRecords: AlumniRecord[];
  alumniGroups: AlumniDiscussionGroup[];
  alumniPosts: AlumniDiscussionPost[];
  alumniPolls: AlumniReunionPoll[];
  alumniPollVotes: AlumniPollVote[];
  students: Student[];
  settings: SchoolSettings | null;
  unitConfig: SchoolUnitConfig;
  userProfile: UserProfile;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<'directory' | 'discussions' | 'polls'>('directory');

  // Directory filters & modal state
  const [search, setSearch] = useState('');
  const [cohortFilter, setCohortFilter] = useState('Semua');
  const [activityFilter, setActivityFilter] = useState<string>('Semua');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingAlumni, setSavingAlumni] = useState(false);
  const [importingGraduates, setImportingGraduates] = useState(false);

  const [alumniForm, setAlumniForm] = useState({
    studentId: '',
    nisn: '',
    fullName: '',
    gender: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    graduationYear: '2025',
    major: unitConfig.defaultMajor,
    className: '',
    currentActivity: 'Kuliah' as AlumniActivityStatus,
    universityOrCompany: '',
    jobTitleOrFaculty: '',
    city: 'Karawang',
    phone: '',
    email: '',
    linkedinOrSocial: '',
  });

  // Discussions per Angkatan state
  const [discussionCohortFilter, setDiscussionCohortFilter] = useState<string>('Semua');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupYear, setNewGroupYear] = useState('2025');
  const [newGroupCategory, setNewGroupCategory] =
    useState<AlumniDiscussionGroup['category']>('Forum Angkatan');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);

  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostType, setNewPostType] = useState<AlumniDiscussionPost['postType']>('Diskusi');
  const [newPostCohort, setNewPostCohort] = useState('Angkatan 2025');
  const [newPostContent, setNewPostContent] = useState('');
  const [savingPost, setSavingPost] = useState(false);

  // Reunion Polls state
  const [pollCohortFilter, setPollCohortFilter] = useState<string>('Semua');
  const [pollFormOpen, setPollFormOpen] = useState(false);
  const [newPollTitle, setNewPollTitle] = useState('');
  const [newPollDesc, setNewPollDesc] = useState('');
  const [newPollYear, setNewPollYear] = useState('Semua');
  const [newPollGroupId, setNewPollGroupId] = useState('');
  const [newPollTopic, setNewPollTopic] =
    useState<AlumniReunionPoll['eventTopic']>('Tanggal Acara');
  const [newPollClosesAt, setNewPollClosesAt] = useState('2026-12-20');
  const [newPollOptions, setNewPollOptions] = useState<string[]>(['', '']);
  const [savingPoll, setSavingPoll] = useState(false);
  const [votingPollId, setVotingPollId] = useState('');

  const isStaffOrAdmin = [
    'super_admin',
    'admin_sekolah',
    'kepala_sekolah',
    'wakil_kepala',
    'guru',
    'wali_kelas',
    'staff_tu',
  ].includes(userProfile.role);

  const isAdmin = ['super_admin', 'admin_sekolah', 'kepala_sekolah'].includes(userProfile.role);

  const availableCohorts = useMemo(() => {
    const years = new Set<string>(['2026', '2025', '2024', '2023', '2022']);
    alumniRecords.forEach((a) => {
      if (a.graduationYear) years.add(a.graduationYear);
    });
    alumniGroups.forEach((g) => {
      if (g.graduationYear && g.graduationYear !== 'Semua') years.add(g.graduationYear);
    });
    alumniPolls.forEach((p) => {
      if (p.graduationYear && p.graduationYear !== 'Semua') years.add(p.graduationYear);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [alumniRecords, alumniGroups, alumniPolls]);

  const unimportedGraduates = useMemo(() => {
    const existingStudentIds = new Set(alumniRecords.map((a) => a.studentId).filter(Boolean));
    const existingNisns = new Set(alumniRecords.map((a) => a.nisn).filter(Boolean));
    return students.filter(
      (s) =>
        s.status === 'Lulus' &&
        !existingStudentIds.has(s.id || '') &&
        (!s.nisn || !existingNisns.has(s.nisn))
    );
  }, [students, alumniRecords]);

  const filteredAlumni = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alumniRecords
      .filter((a) => {
        const matchCohort = cohortFilter === 'Semua' || a.graduationYear === cohortFilter;
        const matchActivity = activityFilter === 'Semua' || a.currentActivity === activityFilter;
        const matchQuery =
          !q ||
          a.fullName.toLowerCase().includes(q) ||
          a.universityOrCompany.toLowerCase().includes(q) ||
          a.jobTitleOrFaculty.toLowerCase().includes(q) ||
          a.city.toLowerCase().includes(q) ||
          a.nisn.toLowerCase().includes(q);
        return matchCohort && matchActivity && matchQuery;
      })
      .sort((a, b) => b.graduationYear.localeCompare(a.graduationYear) || a.fullName.localeCompare(b.fullName));
  }, [alumniRecords, cohortFilter, activityFilter, search]);

  const filteredGroups = useMemo(() => {
    return alumniGroups
      .filter(
        (g) =>
          discussionCohortFilter === 'Semua' ||
          g.graduationYear === discussionCohortFilter ||
          g.graduationYear === 'Semua'
      )
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
  }, [alumniGroups, discussionCohortFilter]);

  const activeGroup = useMemo(() => {
    if (selectedGroupId) {
      const found = filteredGroups.find((g) => g.id === selectedGroupId);
      if (found) return found;
    }
    return filteredGroups[0] || null;
  }, [filteredGroups, selectedGroupId]);

  const activeGroupPosts = useMemo(() => {
    if (!activeGroup?.id) return [];
    return alumniPosts.filter((p) => p.groupId === activeGroup.id);
  }, [alumniPosts, activeGroup]);

  const filteredPolls = useMemo(() => {
    return alumniPolls.filter(
      (p) =>
        pollCohortFilter === 'Semua' ||
        p.graduationYear === pollCohortFilter ||
        p.graduationYear === 'Semua'
    );
  }, [alumniPolls, pollCohortFilter]);

  const metrics = useMemo(() => {
    const studying = alumniRecords.filter(
      (a) => a.currentActivity === 'Kuliah' || a.currentActivity === 'Studi & Kerja'
    ).length;
    const working = alumniRecords.filter(
      (a) =>
        a.currentActivity === 'Bekerja' ||
        a.currentActivity === 'Wirausaha' ||
        a.currentActivity === 'Studi & Kerja'
    ).length;
    const openPolls = alumniPolls.filter((p) => !p.isClosed).length;
    return {
      total: alumniRecords.length,
      studying,
      working,
      groups: alumniGroups.length,
      openPolls,
    };
  }, [alumniRecords, alumniGroups, alumniPolls]);

  const openAddAlumni = () => {
    setEditingId(null);
    setAlumniForm({
      studentId: '',
      nisn: '',
      fullName: '',
      gender: 'Laki-laki',
      graduationYear: '2025',
      major: unitConfig.defaultMajor,
      className: unitConfig.defaultClassFallback,
      currentActivity: 'Kuliah',
      universityOrCompany: '',
      jobTitleOrFaculty: '',
      city: 'Karawang',
      phone: '',
      email: '',
      linkedinOrSocial: '',
    });
    setFormOpen(true);
  };

  const openEditAlumni = (rec: AlumniRecord) => {
    setEditingId(rec.id || null);
    setAlumniForm({
      studentId: rec.studentId || '',
      nisn: rec.nisn || '',
      fullName: rec.fullName,
      gender: rec.gender,
      graduationYear: rec.graduationYear,
      major: rec.major || unitConfig.defaultMajor,
      className: rec.className || '',
      currentActivity: rec.currentActivity,
      universityOrCompany: rec.universityOrCompany || '',
      jobTitleOrFaculty: rec.jobTitleOrFaculty || '',
      city: rec.city || '',
      phone: rec.phone || '',
      email: rec.email || '',
      linkedinOrSocial: rec.linkedinOrSocial || '',
    });
    setFormOpen(true);
  };

  const handleSaveAlumni = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alumniForm.fullName.trim() || !alumniForm.graduationYear.trim()) {
      notify('error', 'Nama lengkap dan tahun kelulusan wajib diisi.');
      return;
    }
    setSavingAlumni(true);
    try {
      const payload = {
        studentId: alumniForm.studentId.slice(0, 128),
        nisn: alumniForm.nisn.trim().slice(0, 30),
        fullName: alumniForm.fullName.trim().slice(0, 120),
        gender: alumniForm.gender,
        graduationYear: alumniForm.graduationYear.trim().slice(0, 20),
        major: alumniForm.major.trim().slice(0, 80),
        className: alumniForm.className.trim().slice(0, 60),
        currentActivity: alumniForm.currentActivity,
        universityOrCompany: alumniForm.universityOrCompany.trim().slice(0, 160),
        jobTitleOrFaculty: alumniForm.jobTitleOrFaculty.trim().slice(0, 160),
        city: alumniForm.city.trim().slice(0, 80),
        phone: alumniForm.phone.trim().slice(0, 40),
        email: alumniForm.email.trim().slice(0, 150),
        linkedinOrSocial: alumniForm.linkedinOrSocial.trim().slice(0, 180),
      };

      if (editingId) {
        await updateDocument('alumni_records', editingId, payload, true);
        await recordAuditLog(
          userProfile.displayName,
          userProfile.role,
          'UPDATE',
          'Manajemen Alumni',
          `Memperbarui data alumni ${payload.fullName} (Angkatan ${payload.graduationYear})`
        );
        notify('success', 'Data alumni berhasil diperbarui.');
      } else {
        await createDocument('alumni_records', generateSafeId('alm'), payload, true);
        await recordAuditLog(
          userProfile.displayName,
          userProfile.role,
          'CREATE',
          'Manajemen Alumni',
          `Menambahkan alumni ${payload.fullName} (Angkatan ${payload.graduationYear})`
        );
        notify('success', 'Alumni baru berhasil ditambahkan.');
      }
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan data alumni.');
    } finally {
      setSavingAlumni(false);
    }
  };

  const handleImportGraduatedStudents = async () => {
    if (unimportedGraduates.length === 0) return;
    setImportingGraduates(true);
    try {
      const currentYear = String(new Date().getFullYear());
      for (const s of unimportedGraduates) {
        await createDocument(
          'alumni_records',
          generateSafeId('alm'),
          {
            studentId: s.id || '',
            nisn: s.nisn || '',
            fullName: s.fullName,
            gender: s.gender,
            graduationYear: currentYear,
            major: s.major || unitConfig.defaultMajor,
            className: s.className || '',
            currentActivity: 'Kuliah',
            universityOrCompany: '',
            jobTitleOrFaculty: '',
            city: 'Karawang',
            phone: s.phone || s.parentPhone || '',
            email: s.email || '',
            linkedinOrSocial: '',
          },
          true
        );
      }
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'IMPORT_ALUMNI',
        'Manajemen Alumni',
        `Mengimpor ${unimportedGraduates.length} siswa berstatus Lulus ke Direktori Alumni`
      );
      notify(
        'success',
        `${unimportedGraduates.length} siswa berstatus Lulus berhasil disinkronkan ke Direktori Alumni.`
      );
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor siswa lulus.');
    } finally {
      setImportingGraduates(false);
    }
  };

  const handleDeleteAlumni = async (rec: AlumniRecord) => {
    if (!rec.id) return;
    try {
      await deleteDocument('alumni_records', rec.id);
      notify('success', `Data alumni ${rec.fullName} dihapus.`);
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menghapus data alumni.');
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setSavingGroup(true);
    try {
      const groupId = generateSafeId('grp');
      await createDocument('alumni_groups', groupId, {
        name: newGroupName.trim().slice(0, 140),
        graduationYear: newGroupYear.trim() || 'Semua',
        category: newGroupCategory,
        description: newGroupDesc.trim().slice(0, 500),
        memberCount: 1,
        isPinned: false,
        createdByName: userProfile.displayName.slice(0, 120),
      });
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'CREATE',
        'Diskusi Alumni',
        `Membuat grup diskusi "${newGroupName.trim()}" (Angkatan ${newGroupYear})`
      );
      setNewGroupName('');
      setNewGroupDesc('');
      setGroupFormOpen(false);
      setSelectedGroupId(groupId);
      notify('success', 'Grup diskusi alumni baru berhasil dibuat.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat grup diskusi.');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup?.id || !newPostTitle.trim() || !newPostContent.trim()) {
      notify('error', 'Judul dan isi diskusi wajib diisi.');
      return;
    }
    setSavingPost(true);
    try {
      await createDocument('alumni_posts', generateSafeId('pst'), {
        groupId: activeGroup.id,
        graduationYear: activeGroup.graduationYear || 'Semua',
        authorUid: userProfile.uid,
        authorName: userProfile.displayName.slice(0, 120),
        authorRole: ROLE_LABELS[userProfile.role].slice(0, 60),
        authorCohort: newPostCohort.trim().slice(0, 40) || `Angkatan ${activeGroup.graduationYear}`,
        title: newPostTitle.trim().slice(0, 160),
        content: newPostContent.trim().slice(0, 2000),
        postType: newPostType,
      });
      setNewPostTitle('');
      setNewPostContent('');
      notify('success', 'Topik diskusi berhasil diterbitkan ke forum angkatan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengirim diskusi.');
    } finally {
      setSavingPost(false);
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOptions = newPollOptions.map((o) => o.trim()).filter(Boolean).slice(0, 8);
    if (!newPollTitle.trim() || cleanedOptions.length < 2) {
      notify('error', 'Judul polling dan minimal 2 opsi pilihan wajib diisi.');
      return;
    }
    setSavingPoll(true);
    try {
      await createDocument('alumni_polls', generateSafeId('poll'), {
        title: newPollTitle.trim().slice(0, 160),
        description: newPollDesc.trim().slice(0, 500),
        graduationYear: newPollYear.trim() || 'Semua',
        groupId: newPollGroupId || activeGroup?.id || '',
        eventTopic: newPollTopic,
        options: cleanedOptions,
        closesAt: newPollClosesAt || '2026-12-31',
        isClosed: false,
        createdByName: userProfile.displayName.slice(0, 120),
      });
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'CREATE',
        'Polling Reuni Alumni',
        `Membuat polling reuni "${newPollTitle.trim()}" (${newPollYear})`
      );
      setNewPollTitle('');
      setNewPollDesc('');
      setNewPollOptions(['', '']);
      setPollFormOpen(false);
      notify('success', 'Polling acara reuni sekolah berhasil dipublikasikan.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal membuat polling reuni.');
    } finally {
      setSavingPoll(false);
    }
  };

  const handleVotePoll = async (poll: AlumniReunionPoll, optionIndex: number) => {
    if (!poll.id || poll.isClosed) return;
    setVotingPollId(poll.id);
    const voteDocId = `${poll.id}_${userProfile.uid}`;
    const existingVote = alumniPollVotes.find((v) => v.id === voteDocId);
    try {
      await setDoc(doc(db, 'alumni_poll_votes', voteDocId), {
        pollId: poll.id,
        optionIndex,
        voterUid: userProfile.uid,
        voterName: userProfile.displayName.slice(0, 120),
        voterCohort:
          poll.graduationYear === 'Semua'
            ? ROLE_LABELS[userProfile.role]
            : `Angkatan ${poll.graduationYear}`,
        schoolId: getActiveSchoolId(),
        createdAt: existingVote?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('success', `Suara Anda untuk "${poll.options[optionIndex]}" telah disimpan.`);
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `alumni_poll_votes/${voteDocId}`);
      } catch (wrappedErr) {
        notify('error', wrappedErr instanceof Error ? wrappedErr.message : 'Gagal mencatat suara.');
      }
    } finally {
      setVotingPollId('');
    }
  };

  const handleTogglePollClosed = async (poll: AlumniReunionPoll) => {
    if (!poll.id) return;
    try {
      await updateDocument('alumni_polls', poll.id, { isClosed: !poll.isClosed });
      notify('success', poll.isClosed ? 'Polling reuni dibuka kembali.' : 'Polling reuni ditutup.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengubah status polling.');
    }
  };

  const handleExportCsv = () => {
    exportToExcelCSV(
      `alumni_${unitConfig.code}_${new Date().toISOString().slice(0, 10)}`,
      [
        'NISN',
        'Nama Lengkap',
        'Gender',
        'Tahun Lulus',
        'Kelas Terakhir',
        unitConfig.majorFieldLabel,
        'Aktivitas Saat Ini',
        'Universitas / Perusahaan',
        'Fakultas / Jabatan',
        'Kota Domisili',
        'Telepon',
        'Email',
      ],
      filteredAlumni.map((a) => [
        a.nisn,
        a.fullName,
        a.gender,
        a.graduationYear,
        a.className,
        a.major,
        a.currentActivity,
        a.universityOrCompany,
        a.jobTitleOrFaculty,
        a.city,
        a.phone,
        a.email,
      ])
    );
    notify('success', `Berhasil mengekspor ${filteredAlumni.length} data alumni.`);
  };

  return (
    <div className="space-y-6">
      {/* KPI Header & Unit Context */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Portal & Manajemen Alumni · {settings?.schoolName || unitConfig.defaultSchoolName}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Pelacakan lulusan (tracer study universitas & karier), forum diskusi per angkatan, serta polling persiapan acara reuni sekolah.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Alumni</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {metrics.total}
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Studi Lanjut</div>
            <div className="text-base font-bold font-mono tabular-nums text-brand dark:text-brand-light">
              {metrics.studying}
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Bekerja / Usaha</div>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {metrics.working}
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Grup & Polling</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {metrics.groups} · {metrics.openPolls}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-module Tabs */}
      <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
        <button
          type="button"
          onClick={() => setTab('directory')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'directory'
              ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          Direktori Lulusan &amp; Karier ({alumniRecords.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('discussions')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'discussions'
              ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Forum &amp; Grup Diskusi Angkatan ({alumniGroups.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('polls')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'polls'
              ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Vote className="w-3.5 h-3.5" />
          Polling Acara Reuni ({alumniPolls.length})
        </button>
      </div>

      {/* TAB 1: ALUMNI DIRECTORY */}
      {tab === 'directory' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, kampus, perusahaan, kota..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <select
                value={cohortFilter}
                onChange={(e) => setCohortFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Semua">Semua Angkatan</option>
                {availableCohorts.map((y) => (
                  <option key={y} value={y}>
                    Lulusan {y}
                  </option>
                ))}
              </select>
              <select
                value={activityFilter}
                onChange={(e) => setActivityFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Semua">Semua Status</option>
                {ACTIVITY_OPTIONS.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canWrite && isStaffOrAdmin && unimportedGraduates.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportGraduatedStudents}
                  disabled={importingGraduates}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {importingGraduates
                    ? 'Mengimpor...'
                    : `Impor Siswa Lulus (${unimportedGraduates.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Ekspor CSV
              </button>
              {canWrite && isStaffOrAdmin && (
                <button
                  type="button"
                  onClick={openAddAlumni}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Data Alumni
                </button>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Alumni &amp; Angkatan</th>
                  <th className="py-3 px-4">Aktivitas Saat Ini</th>
                  <th className="py-3 px-4">Universitas / Perusahaan</th>
                  <th className="py-3 px-4">Domisili &amp; Kontak</th>
                  {canWrite && isStaffOrAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredAlumni.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      Belum ada data alumni yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredAlumni.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{rec.fullName}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Lulus {rec.graduationYear} · {rec.className || rec.major} · NISN {rec.nisn || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-brand dark:text-brand-light">
                        {rec.currentActivity}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          {rec.currentActivity === 'Kuliah' ? (
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span>{rec.universityOrCompany || 'Belum diisi'}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {rec.jobTitleOrFaculty || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>{rec.city || 'Indonesia'}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {[rec.phone, rec.email, rec.linkedinOrSocial].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </td>
                      {canWrite && isStaffOrAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditAlumni(rec)}
                            className="text-xs font-medium text-brand dark:text-brand-light hover:underline mr-3 cursor-pointer"
                          >
                            Edit
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteAlumni(rec)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label={`Hapus ${rec.fullName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: COHORT DISCUSSION GROUPS & THREADS */}
      {tab === 'discussions' && (
        <div className="space-y-4">
          {/* Angkatan Selector + Create Group CTA */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
                Filter Angkatan:
              </span>
              <button
                type="button"
                onClick={() => setDiscussionCohortFilter('Semua')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  discussionCohortFilter === 'Semua'
                    ? 'bg-brand text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Semua
              </button>
              {availableCohorts.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setDiscussionCohortFilter(y)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums cursor-pointer ${
                    discussionCohortFilter === y
                      ? 'bg-brand text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Angkatan {y}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setGroupFormOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Grup Diskusi
            </button>
          </div>

          {groupFormOpen && (
            <form
              onSubmit={handleCreateGroup}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Buat Grup Diskusi Alumni / Angkatan Baru</h3>
                <button
                  type="button"
                  onClick={() => setGroupFormOpen(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Nama Grup (cth: Alumni Angkatan 2023 Karawang)"
                  className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <select
                  value={newGroupYear}
                  onChange={(e) => setNewGroupYear(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Semua">Lintas Angkatan</option>
                  {availableCohorts.map((y) => (
                    <option key={y} value={y}>
                      Angkatan {y}
                    </option>
                  ))}
                </select>
                <select
                  value={newGroupCategory}
                  onChange={(e) =>
                    setNewGroupCategory(e.target.value as AlumniDiscussionGroup['category'])
                  }
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {GROUP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Deskripsi singkat tujuan grup diskusi ini..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGroupFormOpen(false)}
                  className="px-3.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingGroup ? 'Menyimpan...' : 'Simpan Grup Diskusi'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Groups Sidebar */}
            <div className="lg:col-span-4 space-y-2.5">
              {filteredGroups.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-500">
                  Belum ada grup diskusi untuk angkatan ini. Klik &quot;Buat Grup Diskusi&quot; untuk memulai.
                </div>
              ) : (
                filteredGroups.map((grp) => {
                  const isActive = activeGroup?.id === grp.id;
                  const postCount = alumniPosts.filter((p) => p.groupId === grp.id).length;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setSelectedGroupId(grp.id || '')}
                      className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-brand text-white border-brand'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-brand/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-sm leading-snug">{grp.name}</div>
                        {grp.isPinned && (
                          <Pin className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isActive ? 'text-white' : 'text-brand'}`} />
                        )}
                      </div>
                      <div
                        className={`text-[11px] mt-1 ${
                          isActive ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {grp.graduationYear === 'Semua' ? 'Lintas Angkatan' : `Angkatan ${grp.graduationYear}`} · {grp.category} · {postCount} topik
                      </div>
                      {grp.description && (
                        <p
                          className={`text-xs mt-2 line-clamp-2 ${
                            isActive ? 'text-white/90' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {grp.description}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Active Group Feed + New Post Composer */}
            <div className="lg:col-span-8 space-y-4">
              {activeGroup ? (
                <>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {activeGroup.graduationYear === 'Semua'
                            ? 'Forum Lintas Angkatan'
                            : `Forum Angkatan ${activeGroup.graduationYear}`}{' '}
                          · {activeGroup.category} · Dibuat oleh {activeGroup.createdByName}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                          {activeGroup.name}
                        </h3>
                        {activeGroup.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                            {activeGroup.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Users className="w-4 h-4" />
                        <span className="tabular-nums">{activeGroup.memberCount} anggota</span>
                      </div>
                    </div>

                    {/* New Discussion Post Composer */}
                    <form onSubmit={handleCreatePost} className="pt-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          required
                          value={newPostTitle}
                          onChange={(e) => setNewPostTitle(e.target.value)}
                          placeholder="Judul topik diskusi / info alumni..."
                          className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        <select
                          value={newPostType}
                          onChange={(e) =>
                            setNewPostType(e.target.value as AlumniDiscussionPost['postType'])
                          }
                          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          {POST_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <input
                          value={newPostCohort}
                          onChange={(e) => setNewPostCohort(e.target.value)}
                          placeholder="Angkatan Anda (cth: Angkatan 2024)"
                          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        <textarea
                          required
                          rows={2}
                          value={newPostContent}
                          onChange={(e) => setNewPostContent(e.target.value)}
                          placeholder="Bagikan kabar terbaru, lowongan kerja, info kampus, atau usulan acara reuni..."
                          className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingPost}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-60 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {savingPost ? 'Mengirim...' : 'Kirim ke Forum'}
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Posts Stream */}
                  {activeGroupPosts.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                      Belum ada topik diskusi pada grup ini. Jadilah yang pertama menulis pesan!
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeGroupPosts.map((post) => (
                        <div
                          key={post.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {post.postType} · {post.authorName} ({post.authorCohort || post.authorRole}) ·{' '}
                                {formatShortDate(post.createdAt)}
                              </div>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                                {post.title}
                              </h4>
                            </div>
                            {(isAdmin || post.authorUid === userProfile.uid) && post.id && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteDocument('alumni_posts', post.id!);
                                  notify('info', 'Postingan diskusi dihapus.');
                                  await onRefresh();
                                }}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                                aria-label="Hapus topik diskusi"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-2 leading-relaxed whitespace-pre-line">
                            {post.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                  Pilih grup diskusi alumni di sebelah kiri atau buat grup baru untuk angkatan Anda.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REUNION EVENT POLLING */}
      {tab === 'polls' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
                Filter Polling Angkatan:
              </span>
              <button
                type="button"
                onClick={() => setPollCohortFilter('Semua')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  pollCohortFilter === 'Semua'
                    ? 'bg-brand text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Semua
              </button>
              {availableCohorts.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setPollCohortFilter(y)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums cursor-pointer ${
                    pollCohortFilter === y
                      ? 'bg-brand text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Angkatan {y}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPollFormOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white shrink-0 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" /> Buat Polling Reuni Baru
            </button>
          </div>

          {pollFormOpen && (
            <form
              onSubmit={handleCreatePoll}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Buat Polling Acara Reuni Sekolah</h3>
                <button
                  type="button"
                  onClick={() => setPollFormOpen(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  value={newPollTitle}
                  onChange={(e) => setNewPollTitle(e.target.value)}
                  placeholder="Judul Polling (cth: Pemilihan Lokasi Reuni Angkatan 2024)"
                  className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <select
                  value={newPollTopic}
                  onChange={(e) =>
                    setNewPollTopic(e.target.value as AlumniReunionPoll['eventTopic'])
                  }
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {POLL_TOPICS.map((t) => (
                    <option key={t} value={t}>
                      Topik: {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={newPollYear}
                  onChange={(e) => setNewPollYear(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Semua">Lintas Angkatan (Semua)</option>
                  {availableCohorts.map((y) => (
                    <option key={y} value={y}>
                      Khusus Angkatan {y}
                    </option>
                  ))}
                </select>
                <select
                  value={newPollGroupId}
                  onChange={(e) => setNewPollGroupId(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">-- Tautkan Grup Diskusi (Opsional) --</option>
                  {alumniGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-500 whitespace-nowrap">Batas Voting:</label>
                  <input
                    type="date"
                    value={newPollClosesAt}
                    onChange={(e) => setNewPollClosesAt(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={newPollDesc}
                onChange={(e) => setNewPollDesc(e.target.value)}
                placeholder="Keterangan singkat acara reuni (waktu, anggaran, atau agenda yang dibahas)..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pilihan Polling (2 – 6 opsi)
                  </label>
                  {newPollOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setNewPollOptions((prev) => [...prev, ''])}
                      className="text-xs font-medium text-brand dark:text-brand-light hover:underline cursor-pointer"
                    >
                      + Tambah Opsi
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {newPollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        required={idx < 2}
                        value={opt}
                        onChange={(e) =>
                          setNewPollOptions((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v))
                          )
                        }
                        placeholder={`Opsi ${idx + 1} (cth: Sabtu, 19 Des 2026 · Aula Sekolah)`}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                      {newPollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNewPollOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPollFormOpen(false)}
                  className="px-3.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPoll}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingPoll ? 'Mempublikasikan...' : 'Publikasikan Polling'}
                </button>
              </div>
            </form>
          )}

          {filteredPolls.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
              Belum ada polling acara reuni untuk filter angkatan ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredPolls.map((poll) => {
                const votesForPoll = alumniPollVotes.filter((v) => v.pollId === poll.id);
                const totalVotes = votesForPoll.length;
                const myVote = votesForPoll.find((v) => v.voterUid === userProfile.uid);
                const linkedGroup = alumniGroups.find((g) => g.id === poll.groupId);

                return (
                  <div
                    key={poll.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {poll.graduationYear === 'Semua'
                            ? 'Lintas Angkatan'
                            : `Angkatan ${poll.graduationYear}`}{' '}
                          · {poll.eventTopic} ·{' '}
                          <span className={poll.isClosed ? 'text-amber-600 font-semibold' : 'text-emerald-600 font-semibold'}>
                            {poll.isClosed ? 'Voting Ditutup' : 'Voting Aktif'}
                          </span>
                        </div>
                        {(isStaffOrAdmin || poll.createdBy === userProfile.uid) && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleTogglePollClosed(poll)}
                              className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                            >
                              {poll.isClosed ? 'Buka' : 'Tutup'}
                            </button>
                            {isAdmin && poll.id && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteDocument('alumni_polls', poll.id!);
                                  notify('info', 'Polling reuni dihapus.');
                                  await onRefresh();
                                }}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <h4 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                        {poll.title}
                      </h4>
                      {poll.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          {poll.description}
                        </p>
                      )}
                      {linkedGroup && (
                        <div className="text-[11px] text-brand dark:text-brand-light mt-1.5">
                          Terkait grup: {linkedGroup.name}
                        </div>
                      )}

                      <div className="space-y-2.5 mt-4">
                        {poll.options.map((optLabel, idx) => {
                          const count = votesForPoll.filter((v) => v.optionIndex === idx).length;
                          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                          const isSelected = myVote?.optionIndex === idx;

                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={poll.isClosed || votingPollId === poll.id}
                              onClick={() => handleVotePoll(poll, idx)}
                              className={`w-full text-left relative overflow-hidden rounded-lg border p-3 transition-colors ${
                                poll.isClosed
                                  ? 'cursor-default border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
                                  : isSelected
                                  ? 'cursor-pointer border-brand bg-brand/5 dark:bg-brand/15 dark:border-brand-light'
                                  : 'cursor-pointer border-slate-200 dark:border-slate-700 hover:border-brand/50 bg-white dark:bg-slate-900'
                              }`}
                            >
                              <div
                                className={`absolute inset-y-0 left-0 transition-all ${
                                  isSelected
                                    ? 'bg-brand/15 dark:bg-brand-light/20'
                                    : 'bg-slate-100 dark:bg-slate-800/80'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative z-10 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  {isSelected ? (
                                    <CheckCircle2 className="w-4 h-4 text-brand dark:text-brand-light shrink-0" />
                                  ) : poll.isClosed ? (
                                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  ) : (
                                    <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                                  )}
                                  <span className="text-xs font-medium text-slate-900 dark:text-white">
                                    {optLabel}
                                  </span>
                                </div>
                                <div className="text-xs font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                                  {count} ({pct}%)
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums font-medium">
                        Total partisipasi: {totalVotes} suara
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3 h-3" /> Batas: {poll.closesAt || 'Fleksibel'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Alumni Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editingId ? 'Perbarui Data Alumni' : 'Tambah Data Alumni Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAlumni} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Nama Lengkap Alumni *</label>
                  <input
                    required
                    value={alumniForm.fullName}
                    onChange={(e) => setAlumniForm({ ...alumniForm, fullName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">NISN</label>
                  <input
                    value={alumniForm.nisn}
                    onChange={(e) => setAlumniForm({ ...alumniForm, nisn: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Tahun Kelulusan *</label>
                  <input
                    required
                    value={alumniForm.graduationYear}
                    onChange={(e) =>
                      setAlumniForm({ ...alumniForm, graduationYear: e.target.value })
                    }
                    placeholder="2025"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Jenis Kelamin</label>
                  <select
                    value={alumniForm.gender}
                    onChange={(e) =>
                      setAlumniForm({
                        ...alumniForm,
                        gender: e.target.value as 'Laki-laki' | 'Perempuan',
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kelas Terakhir</label>
                  <input
                    value={alumniForm.className}
                    onChange={(e) => setAlumniForm({ ...alumniForm, className: e.target.value })}
                    placeholder="XII IPA 1"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{unitConfig.majorFieldLabel}</label>
                  <input
                    value={alumniForm.major}
                    onChange={(e) => setAlumniForm({ ...alumniForm, major: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Status Saat Ini</label>
                  <select
                    value={alumniForm.currentActivity}
                    onChange={(e) =>
                      setAlumniForm({
                        ...alumniForm,
                        currentActivity: e.target.value as AlumniActivityStatus,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {ACTIVITY_OPTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">
                    Universitas / Perusahaan / Usaha Saat Ini
                  </label>
                  <input
                    value={alumniForm.universityOrCompany}
                    onChange={(e) =>
                      setAlumniForm({ ...alumniForm, universityOrCompany: e.target.value })
                    }
                    placeholder="cth: IPB University / PT Pupuk Kujang Cikampek"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Jurusan Kuliah / Jabatan Pekerjaan
                  </label>
                  <input
                    value={alumniForm.jobTitleOrFaculty}
                    onChange={(e) =>
                      setAlumniForm({ ...alumniForm, jobTitleOrFaculty: e.target.value })
                    }
                    placeholder="cth: S1 Teknik Informatika / Process Engineer"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kota Domisili</label>
                  <input
                    value={alumniForm.city}
                    onChange={(e) => setAlumniForm({ ...alumniForm, city: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">No. WhatsApp / Telepon</label>
                  <input
                    value={alumniForm.phone}
                    onChange={(e) => setAlumniForm({ ...alumniForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email Alumni</label>
                  <input
                    type="email"
                    value={alumniForm.email}
                    onChange={(e) => setAlumniForm({ ...alumniForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">LinkedIn / Media Sosial</label>
                  <input
                    value={alumniForm.linkedinOrSocial}
                    onChange={(e) =>
                      setAlumniForm({ ...alumniForm, linkedinOrSocial: e.target.value })
                    }
                    placeholder="@akun atau linkedin.com/in/..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAlumni}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingAlumni ? 'Menyimpan...' : 'Simpan Data Alumni'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

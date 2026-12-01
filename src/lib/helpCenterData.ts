import {
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  deleteDocument,
  fetchCollectionSafe,
  generateSafeId,
  getActiveSchoolId,
  getActiveUnitConfig,
  handleFirestoreError,
  OperationType,
  recordAuditLog,
  where,
} from './firebase.ts';
import type {
  HelpFaq,
  HelpFaqAudience,
  HelpFaqCategory,
  UserProfile,
  UserRole,
} from '../types/edusmart.ts';

export interface DefaultHelpFaqSeed {
  id: string;
  title: string;
  answer: string;
  category: HelpFaqCategory;
  targetRole: HelpFaqAudience;
  steps: string[];
  relatedModule: string;
  sortOrder: number;
}

export const DEFAULT_HELP_FAQ_SEEDS: DefaultHelpFaqSeed[] = [
  {
    id: 'faq_parent_overview',
    title: 'Bagaimana cara memantau nilai, absensi, dan tagihan anak di Portal Orang Tua?',
    answer:
      'Orang tua atau wali murid dapat memantau seluruh perkembangan belajar dan administrasi anak secara real-time melalui menu Portal Orang Tua. Data disaring otomatis hanya untuk anak yang sudah tertaut dengan akun Anda.',
    category: 'Memulai & Akun',
    targetRole: 'Orang Tua',
    steps: [
      'Masuk ke sistem menggunakan akun Google atau email terverifikasi yang terdaftar sebagai Orang Tua.',
      'Buka menu Portal Orang Tua pada bilah navigasi kiri.',
      'Jika Anda memiliki lebih dari satu anak di sekolah, pilih nama anak pada menu dropdown di bagian kanan atas kartu profil.',
      'Gulir halaman untuk melihat Nilai & Capaian Akademik, Tagihan SPP, Riwayat Kehadiran, Jadwal Pelajaran, dan Tugas Aktif.',
      'Klik tombol "Lihat & Cetak Rapor" untuk meninjau atau mencetak ringkasan rapor sementara.',
    ],
    relatedModule: 'parent_portal',
    sortOrder: 1,
  },
  {
    id: 'faq_parent_link_child',
    title: 'Mengapa muncul pesan "Belum Ada Data Anak Tertaut" saat pertama kali login?',
    answer:
      'Demi keamanan dan privasi data peserta didik, akun Orang Tua hanya dapat mengakses data siswa yang telah ditautkan secara resmi oleh Admin Sekolah atau Wali Kelas.',
    category: 'Memulai & Akun',
    targetRole: 'Orang Tua',
    steps: [
      'Catat alamat email akun Google / email terverifikasi yang Anda gunakan untuk masuk ke Aplikasi Manajemen Sekolah.',
      'Hubungi Admin Sekolah atau Staff Tata Usaha dan sampaikan NIS/NISN serta nama lengkap anak Anda.',
      'Admin Sekolah akan menautkan akun Anda pada menu Pengaturan & Keamanan -> Pengguna & Hak Akses atau Data Siswa.',
      'Setelah ditautkan, muat ulang halaman (Refresh) untuk langsung melihat data akademik dan tagihan anak.',
    ],
    relatedModule: 'parent_portal',
    sortOrder: 2,
  },
  {
    id: 'faq_parent_finance',
    title: 'Bagaimana cara memeriksa status pembayaran SPP dan rincian tunggakan?',
    answer:
      'Seluruh tagihan SPP bulanan, uang kegiatan, cicilan, beserta status pelunasan tercatat pada panel Tagihan Sekolah & Riwayat Pembayaran di Portal Orang Tua.',
    category: 'Keuangan & SPP',
    targetRole: 'Orang Tua',
    steps: [
      'Buka menu Portal Orang Tua lalu lihat kartu "Tagihan Sekolah & Riwayat Pembayaran".',
      'Periksa tanggal jatuh tempo, nominal tagihan, dan jumlah yang sudah terbayar.',
      'Status "Lunas" berwarna hijau menandakan tagihan sudah terverifikasi bendahara sekolah.',
      'Jika sudah melakukan transfer namun status masih "Cicilan" atau "Belum Lunas", hubungi Bendahara / Tata Usaha dengan menyertakan bukti transfer.',
    ],
    relatedModule: 'parent_portal',
    sortOrder: 3,
  },
  {
    id: 'faq_parent_attendance_tasks',
    title: 'Bagaimana cara mengetahui jika anak izin, sakit, atau memiliki tugas mendekati batas waktu?',
    answer:
      'Portal Orang Tua menampilkan catatan absensi harian (QR Code, RFID, atau manual) beserta daftar tugas dan ujian aktif sesuai kelas anak.',
    category: 'Absensi & Jadwal',
    targetRole: 'Orang Tua',
    steps: [
      'Periksa kartu "Riwayat Kehadiran Anak" untuk melihat tanggal, mata pelajaran, metode absensi, dan keterangan (Hadir, Izin, Sakit, atau Terlambat).',
      'Periksa kartu "Jadwal Pelajaran" untuk mengetahui jam masuk dan ruang kelas anak setiap hari.',
      'Lihat bagian "Tugas & Ujian Aktif" guna memantau tenggat pengumpulan tugas dari guru pengampu.',
    ],
    relatedModule: 'parent_portal',
    sortOrder: 4,
  },
  {
    id: 'faq_student_getting_started',
    title: 'Panduan siswa baru: Menu apa saja yang tersedia di Dashboard Siswa?',
    answer:
      'Akun Siswa memberikan akses terpadu ke jadwal pelajaran, presensi digital, materi & kuis E-Learning, rekap nilai rapor, perpustakaan, ekstrakurikuler, serta pengumuman sekolah.',
    category: 'Memulai & Akun',
    targetRole: 'Siswa',
    steps: [
      'Gunakan Dashboard Utama untuk melihat ringkasan kehadiran, agenda kegiatan, dan pengumuman terbaru.',
      'Buka "Kelas, Mapel & Jadwal" untuk memeriksa jadwal pelajaran dan nama guru pengampu.',
      'Akses "E-Learning & CBT" untuk mengunduh modul belajar, mengunggah tugas, dan mengikuti kuis online.',
      'Pantau capaian nilai Anda melalui menu "Nilai & Rapor".',
    ],
    relatedModule: 'dashboard',
    sortOrder: 5,
  },
  {
    id: 'faq_student_elearning',
    title: 'Bagaimana cara mengunduh materi, mengumpulkan tugas, dan mengerjakan kuis CBT?',
    answer:
      'Seluruh kegiatan pembelajaran daring dikumpulkan di modul E-Learning & CBT. Siswa dapat mengunduh bahan ajar, mengirim jawaban tugas, dan langsung melihat skor kuis objektif.',
    category: 'E-Learning & CBT',
    targetRole: 'Siswa',
    steps: [
      'Klik menu "E-Learning & CBT" pada bilah navigasi kiri.',
      'Gunakan filter jenis konten (Materi, Tugas, atau Kuis) atau filter mata pelajaran.',
      'Pada item bertipe Materi, klik tautan dokumen untuk membaca atau mengunduh modul PDF.',
      'Pada item bertipe Tugas, tulis ringkasan jawaban atau tempel tautan berkas tugas lalu kirim sebelum tanggal batas waktu.',
      'Pada item bertipe Kuis CBT, klik "Kerjakan Kuis", pilih jawaban tiap soal, lalu klik kirim untuk mendapatkan nilai otomatis beserta pembahasannya.',
    ],
    relatedModule: 'elearning',
    sortOrder: 6,
  },
  {
    id: 'faq_student_grades',
    title: 'Bagaimana cara melihat nilai tugas, UTS/UAS, dan status validasi rapor?',
    answer:
      'Siswa dapat memantau rincian komponen nilai per mata pelajaran beserta predikat dan catatan wali kelas di modul Nilai & Rapor.',
    category: 'Akademik & Nilai',
    targetRole: 'Siswa',
    steps: [
      'Buka menu "Nilai & Rapor" pada sidebar.',
      'Pilih mata pelajaran atau semester aktif untuk melihat komponen nilai Tugas, Harian, Praktik, Proyek, UTS, dan UAS.',
      'Periksa kolom "Status Validasi" (Draft, Disetujui Wali Kelas, atau Disetujui Kepala Sekolah) untuk memastikan nilai sudah final.',
    ],
    relatedModule: 'grades',
    sortOrder: 7,
  },
  {
    id: 'faq_student_library',
    title: 'Bagaimana cara mencari buku perpustakaan dan melihat batas waktu pengembalian?',
    answer:
      'Katalog buku dan status ketersediaan stok dapat dicari langsung di modul Perpustakaan sebelum Anda meminjam buku ke petugas perpustakaan.',
    category: 'Perpustakaan & Layanan',
    targetRole: 'Siswa',
    steps: [
      'Buka menu "Perpustakaan" pada bilah navigasi.',
      'Cari judul buku, pengarang, atau kategori di kolom pencarian.',
      'Periksa kode rak (contoh: RAK-A1) dan jumlah stok tersedia sebelum mengambil buku di perpustakaan.',
      'Pantau tab sirkulasi peminjaman agar mengembalikan buku tepat waktu sebelum tanggal jatuh tempo dan menghindari denda.',
    ],
    relatedModule: 'library',
    sortOrder: 8,
  },
  {
    id: 'faq_all_account_security',
    title: 'Bagaimana cara memperbarui profil dan menjaga keamanan kata sandi akun?',
    answer:
      'Anda dapat memperbarui nama tampilan, nomor telepon, foto profil, maupun mengganti kata sandi akun kapan saja melalui menu Profil di pojok kanan atas.',
    category: 'Memulai & Akun',
    targetRole: 'Semua',
    steps: [
      'Klik foto atau nama Anda di pojok kanan atas layar.',
      'Pilih "Ubah Profil & Keamanan Akun".',
      'Perbarui data kontak pada tab Profil, atau buka tab Keamanan untuk memperbarui kata sandi sesuai kebijakan kompleksitas sekolah.',
      'Selalu klik "Keluar dari Sistem" jika menggunakan komputer atau perangkat bersama.',
    ],
    relatedModule: 'communication',
    sortOrder: 9,
  },
  {
    id: 'faq_all_communication',
    title: 'Di mana saya bisa melihat pengumuman resmi sekolah dan agenda kegiatan terbaru?',
    answer:
      'Semua pengumuman ujian, rapat komite, hari libur akademik, dan pesan wali kelas tersedia di modul Komunikasi & Agenda serta ikon lonceng notifikasi.',
    category: 'Perpustakaan & Layanan',
    targetRole: 'Semua',
    steps: [
      'Klik ikon lonceng di bilah atas untuk melihat 4 pengumuman terbaru secara cepat.',
      'Atau buka menu "Komunikasi & Agenda" di sidebar untuk membaca isi pengumuman lengkap sesuai sasaran (Semua, Siswa, atau Orang Tua).',
      'Catat tanggal kegiatan pada pengumuman agar tidak melewatkan jadwal pembagian rapor atau ujian.',
    ],
    relatedModule: 'communication',
    sortOrder: 10,
  },
];

export async function fetchHelpFaqs(): Promise<HelpFaq[]> {
  const items = await fetchCollectionSafe<HelpFaq>('help_faqs', [
    where('schoolId', '==', getActiveSchoolId()),
  ]);
  return sortHelpFaqs(items);
}

export function sortHelpFaqs(faqs: HelpFaq[]): HelpFaq[] {
  return [...faqs].sort((a, b) => {
    const orderDiff = Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
    if (orderDiff !== 0) return orderDiff;
    return (a.title || '').localeCompare(b.title || '', 'id-ID');
  });
}

export function filterHelpFaqs(
  faqs: HelpFaq[],
  options: {
    search?: string;
    category?: string;
    audience?: string;
    includeUnpublished?: boolean;
    activeRole?: UserRole;
  }
): HelpFaq[] {
  const queryText = (options.search || '').trim().toLowerCase();
  const categoryFilter = options.category || 'Semua';
  const audienceFilter = options.audience || 'Semua Peran';

  const filtered = sortHelpFaqs(faqs).filter((faq) => {
    if (!options.includeUnpublished && !faq.isPublished) return false;

    if (categoryFilter !== 'Semua' && faq.category !== categoryFilter) {
      return false;
    }

    if (audienceFilter === 'Orang Tua') {
      if (faq.targetRole !== 'Orang Tua' && faq.targetRole !== 'Semua') {
        return false;
      }
    } else if (audienceFilter === 'Siswa') {
      if (faq.targetRole !== 'Siswa' && faq.targetRole !== 'Semua') {
        return false;
      }
    } else if (audienceFilter === 'Umum') {
      if (faq.targetRole !== 'Semua') return false;
    }

    if (queryText) {
      const haystack = [
        faq.title,
        faq.answer,
        faq.category,
        faq.targetRole,
        ...(Array.isArray(faq.steps) ? faq.steps : []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(queryText)) return false;
    }

    return true;
  });

  if (options.activeRole === 'orang_tua' && audienceFilter === 'Semua Peran') {
    return [...filtered].sort((a, b) => {
      const score = (r: HelpFaqAudience) => (r === 'Orang Tua' ? 0 : r === 'Semua' ? 1 : 2);
      const diff = score(a.targetRole) - score(b.targetRole);
      return diff !== 0 ? diff : Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
    });
  }

  if (options.activeRole === 'siswa' && audienceFilter === 'Semua Peran') {
    return [...filtered].sort((a, b) => {
      const score = (r: HelpFaqAudience) => (r === 'Siswa' ? 0 : r === 'Semua' ? 1 : 2);
      const diff = score(a.targetRole) - score(b.targetRole);
      return diff !== 0 ? diff : Number(a.sortOrder || 0) - Number(b.sortOrder || 0);
    });
  }

  return filtered;
}

export async function seedDefaultHelpFaqs(existingFaqs: HelpFaq[] = []): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');

  const unit = getActiveUnitConfig();
  const existingIds = new Set(existingFaqs.map((f) => f.id).filter(Boolean));
  const missingSeeds = DEFAULT_HELP_FAQ_SEEDS.filter(
    (seed) => !existingIds.has(`${unit.docPrefix}${seed.id}`)
  );
  if (missingSeeds.length === 0) return 0;

  const batch = writeBatch(db);
  for (const seed of missingSeeds) {
    batch.set(doc(db, 'help_faqs', `${unit.docPrefix}${seed.id}`), {
      title: seed.title.slice(0, 160),
      answer: seed.answer.slice(0, 1500),
      category: seed.category,
      targetRole: seed.targetRole,
      steps: seed.steps.slice(0, 10).map((s) => s.slice(0, 300)),
      relatedModule: seed.relatedModule.slice(0, 40),
      sortOrder: seed.sortOrder,
      helpfulCount: 0,
      isPublished: true,
      schoolId: unit.schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'help_faqs');
  }
  return missingSeeds.length;
}

export async function saveHelpFaq(
  payload: {
    id?: string;
    title: string;
    answer: string;
    category: HelpFaqCategory;
    targetRole: HelpFaqAudience;
    steps: string[];
    relatedModule: string;
    sortOrder: number;
    isPublished: boolean;
  },
  actor: UserProfile
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');

  const cleanTitle = payload.title.trim().slice(0, 160);
  const cleanAnswer = payload.answer.trim().slice(0, 1500);
  if (!cleanTitle || !cleanAnswer) {
    throw new Error('Judul pertanyaan dan jawaban panduan wajib diisi.');
  }

  const cleanSteps = payload.steps
    .map((s) => s.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 10);

  const cleanSortOrder = Math.max(0, Math.min(1000, Math.round(Number(payload.sortOrder) || 0)));
  const cleanRelatedModule = (payload.relatedModule || '').trim().slice(0, 40);

  if (payload.id) {
    try {
      await updateDoc(doc(db, 'help_faqs', payload.id), {
        title: cleanTitle,
        answer: cleanAnswer,
        category: payload.category,
        targetRole: payload.targetRole,
        steps: cleanSteps,
        relatedModule: cleanRelatedModule,
        sortOrder: cleanSortOrder,
        isPublished: Boolean(payload.isPublished),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `help_faqs/${payload.id}`);
    }
    await recordAuditLog(
      actor.displayName,
      actor.role,
      'UPDATE',
      'Pusat Bantuan',
      `Memperbarui panduan FAQ: "${cleanTitle}"`
    );
    return payload.id;
  }

  const newId = generateSafeId('faq');
  try {
    await setDoc(doc(db, 'help_faqs', newId), {
      title: cleanTitle,
      answer: cleanAnswer,
      category: payload.category,
      targetRole: payload.targetRole,
      steps: cleanSteps,
      relatedModule: cleanRelatedModule,
      sortOrder: cleanSortOrder,
      helpfulCount: 0,
      isPublished: Boolean(payload.isPublished),
      schoolId: getActiveSchoolId(),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `help_faqs/${newId}`);
  }
  await recordAuditLog(
    actor.displayName,
    actor.role,
    'CREATE',
    'Pusat Bantuan',
    `Menambahkan panduan FAQ baru: "${cleanTitle}" (${payload.targetRole})`
  );
  return newId;
}

export async function removeHelpFaq(faq: HelpFaq, actor: UserProfile): Promise<void> {
  if (!faq.id) return;
  await deleteDocument('help_faqs', faq.id);
  await recordAuditLog(
    actor.displayName,
    actor.role,
    'DELETE',
    'Pusat Bantuan',
    `Menghapus panduan FAQ: "${faq.title}"`
  );
}

export async function markHelpFaqHelpful(faqId: string): Promise<void> {
  if (!faqId) return;
  try {
    await updateDoc(doc(db, 'help_faqs', faqId), {
      helpfulCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `help_faqs/${faqId}`);
  }
}

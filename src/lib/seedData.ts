import { writeBatch, doc, serverTimestamp } from 'firebase/firestore';
import { db, auth, getActiveSchoolLevel } from './firebase.ts';
import {
  ALL_ROLES,
  DEFAULT_ROLE_MODULES,
  ROLE_LABELS,
  SchoolLevel,
} from '../types/edusmart.ts';
import { DEFAULT_HELP_FAQ_SEEDS } from './helpCenterData.ts';
import {
  getRolePermissionDocId,
  getSchoolUnitConfig,
  type SchoolUnitConfig,
} from './schoolUnits.ts';

interface UnitSeedBundle {
  classes: Array<{
    id: string;
    name: string;
    level: string;
    major: string;
    homeroomTeacherId: string;
    homeroomTeacherName: string;
    academicYear: string;
    capacity: number;
    room: string;
  }>;
  employees: Array<{
    id: string;
    nip: string;
    type: 'Guru' | 'Tenaga Kependidikan';
    fullName: string;
    position: string;
    subjects: string;
    lastEducation: string;
    employmentStatus: 'PNS' | 'PPPK' | 'GTY' | 'GTT' | 'Tetap Yayasan' | 'Honorer';
    phone: string;
    email: string;
    address: string;
    workHistory: string;
    baseSalary: number;
    allowance: number;
    leaveDaysRemaining: number;
    status: 'Aktif' | 'Cuti' | 'Nonaktif';
    employeeUid: string;
  }>;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    teacherId: string;
    teacherName: string;
    weeklyHours: number;
    kkm: number;
  }>;
  schedules: Array<{
    id: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    teacherId: string;
    teacherName: string;
    dayOfWeek: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
    startTime: string;
    endTime: string;
    room: string;
    academicYear: string;
  }>;
  students: Array<{
    id: string;
    nis: string;
    nisn: string;
    fullName: string;
    gender: 'Laki-laki' | 'Perempuan';
    birthPlace: string;
    birthDate: string;
    religion: string;
    address: string;
    phone: string;
    email: string;
    fatherName: string;
    motherName: string;
    guardianName: string;
    parentOccupation: string;
    parentPhone: string;
    parentUid: string;
    studentUid: string;
    entryYear: string;
    classId: string;
    className: string;
    major: string;
    status: 'Aktif' | 'Tidak Aktif' | 'Mutasi' | 'Lulus';
    educationHistory: string;
  }>;
  prevAttendanceClass: { id: string; name: string };
  currentAttendanceClass: { id: string; name: string };
  prevFinanceTitle: string;
  prevFinanceIncomeTitle: string;
  prevFinanceExpenseTitle: string;
  currentFinanceActivityTitle: string;
  currentFinanceIncomeTitle: string;
  currentFinanceExpenseTitle: string;
  elearningItems: Array<{
    id: string;
    itemType: 'Materi' | 'Tugas' | 'Kuis' | 'Ujian';
    title: string;
    subjectName: string;
    classId: string;
    className: string;
    teacherName: string;
    description: string;
    resourceType: 'PDF' | 'Video' | 'Dokumen' | 'CBT';
    resourceUrl: string;
    dueDate: string;
    questions: string[];
  }>;
  grades: Array<{
    id: string;
    studentId: string;
    studentName: string;
    nis: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    tugas: number;
    harian: number;
    praktik: number;
    proyek: number;
    uts: number;
    uas: number;
    finalScore: number;
    predicate: 'A' | 'B' | 'C' | 'D';
    competencyDesc: string;
    attitude: string;
    extracurricularNote: string;
    homeroomNote: string;
    validationStatus: 'Draft' | 'Disetujui Wali Kelas' | 'Disetujui Kepala Sekolah';
    parentUid: string;
    studentUid: string;
  }>;
  books: Array<{
    id: string;
    isbn: string;
    title: string;
    category: string;
    author: string;
    publisher: string;
    year: number;
    stock: number;
    availableStock: number;
    shelfCode: string;
  }>;
  inventory: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    quantity: number;
    condition: 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
    location: string;
    purchaseYear: number;
    assetValue: number;
    maintenanceHistory: string;
  }>;
  admissions: Array<{
    id: string;
    registrationNo: string;
    fullName: string;
    nisn: string;
    gender: 'Laki-laki' | 'Perempuan';
    birthDate: string;
    originSchool: string;
    parentName: string;
    parentPhone: string;
    parentEmail: string;
    desiredMajor: string;
    documentStatus: 'Belum Lengkap' | 'Lengkap' | 'Terverifikasi';
    adminScore: number;
    academicScore: number;
    status: 'Pendaftar Baru' | 'Lolos Administrasi' | 'Lulus Seleksi' | 'Daftar Ulang' | 'Diterima Aktif' | 'Tidak Lulus';
  }>;
  extracurriculars: Array<{
    id: string;
    name: string;
    coachName: string;
    scheduleDay: string;
    scheduleTime: string;
    location: string;
    memberCount: number;
    membersNote: string;
    achievements: string;
  }>;
  announcements: Array<{
    id: string;
    type: 'Pengumuman' | 'Kegiatan' | 'Pesan';
    title: string;
    content: string;
    audience: 'Semua' | 'Guru' | 'Siswa' | 'Orang Tua';
    eventDate: string;
    channel: 'Aplikasi' | 'WhatsApp' | 'Email';
    senderName: string;
  }>;
}

function buildUnitSeedBundle(unit: SchoolUnitConfig, uid: string): UnitSeedBundle {
  const p = unit.docPrefix;
  const pid = (rawId: string) => `${p}${rawId}`;

  if (unit.level === 'SD') {
    return {
      classes: [
        { id: pid('cls_1_a'), name: 'I Merdeka A', level: '1', major: 'Fase A (Kelas 1-2)', homeroomTeacherId: pid('emp_guru_1'), homeroomTeacherName: 'Dewi Kartika, S.Pd.SD.', academicYear: '2026/2027', capacity: 28, room: 'Ruang 1A' },
        { id: pid('cls_3_b'), name: 'III Merdeka B', level: '3', major: 'Fase B (Kelas 3-4)', homeroomTeacherId: pid('emp_guru_2'), homeroomTeacherName: 'Ahmad Hidayat, S.Pd.', academicYear: '2026/2027', capacity: 30, room: 'Ruang 3B' },
        { id: pid('cls_5_a'), name: 'V Merdeka A', level: '5', major: 'Fase C (Kelas 5-6)', homeroomTeacherId: pid('emp_guru_3'), homeroomTeacherName: 'Sri Wahyuni, M.Pd.', academicYear: '2026/2027', capacity: 30, room: 'Ruang 5A' },
        { id: pid('cls_6_a'), name: 'VI Merdeka A', level: '6', major: 'Fase C (Kelas 5-6)', homeroomTeacherId: pid('emp_guru_3'), homeroomTeacherName: 'Sri Wahyuni, M.Pd.', academicYear: '2026/2027', capacity: 30, room: 'Ruang 6A' },
      ],
      employees: [
        {
          id: pid('emp_guru_1'), nip: '198605122011012008', type: 'Guru', fullName: 'Dewi Kartika, S.Pd.SD.', position: 'Guru Kelas I Merdeka A',
          subjects: 'Tematik Fase A & Literasi', lastEducation: 'S1 PGSD Universitas Negeri Jakarta', employmentStatus: 'PNS', phone: '081270011001',
          email: 'dewi.kartika@sdn-harapanbangsa01.sch.id', address: 'Jl. Gandaria Selatan No. 10', workHistory: '2011-sekarang: Guru Kelas SD',
          baseSalary: 4600000, allowance: 950000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_guru_2'), nip: '198803202014021004', type: 'Guru', fullName: 'Ahmad Hidayat, S.Pd.', position: 'Guru Kelas III Merdeka B',
          subjects: 'Matematika SD & PJOK', lastEducation: 'S1 PGSD UPI Bandung', employmentStatus: 'PNS', phone: '081370011002',
          email: 'ahmad.hidayat@sdn-harapanbangsa01.sch.id', address: 'Jl. Radio Dalam No. 19', workHistory: '2014-sekarang: Guru Kelas & Olahraga',
          baseSalary: 4500000, allowance: 900000, leaveDaysRemaining: 11, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_guru_3'), nip: '198411092009032005', type: 'Guru', fullName: 'Sri Wahyuni, M.Pd.', position: 'Guru Kelas VI Merdeka A',
          subjects: 'IPAS & Bahasa Indonesia', lastEducation: 'S2 Pendidikan Dasar UNJ', employmentStatus: 'PNS', phone: '081570011003',
          email: 'sri.wahyuni@sdn-harapanbangsa01.sch.id', address: 'Jl. Cipete Raya No. 31', workHistory: '2009-sekarang: Wali Kelas Tinggi SD',
          baseSalary: 5100000, allowance: 1150000, leaveDaysRemaining: 10, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_tu_1'), nip: '199304172019011002', type: 'Tenaga Kependidikan', fullName: 'Fajar Nugraha, A.Md.', position: 'Operator Dapodik & Tata Usaha SD',
          subjects: 'Administrasi SD', lastEducation: 'D3 Sistem Informasi', employmentStatus: 'Tetap Yayasan', phone: '085670011004',
          email: 'fajar.tu@sdn-harapanbangsa01.sch.id', address: 'Jl. Petogogan II No. 8', workHistory: '2019-sekarang: Operator Sekolah Dasar',
          baseSalary: 3500000, allowance: 650000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
        },
      ],
      subjects: [
        { id: pid('sub_mat'), code: 'MAT-SD', name: 'Matematika SD', category: 'Wajib', teacherId: pid('emp_guru_2'), teacherName: 'Ahmad Hidayat, S.Pd.', weeklyHours: 5, kkm: 72 },
        { id: pid('sub_ipas'), code: 'IPAS-SD', name: 'Ilmu Pengetahuan Alam & Sosial (IPAS)', category: 'Wajib', teacherId: pid('emp_guru_3'), teacherName: 'Sri Wahyuni, M.Pd.', weeklyHours: 5, kkm: 72 },
        { id: pid('sub_ind'), code: 'IND-SD', name: 'Bahasa Indonesia', category: 'Wajib', teacherId: pid('emp_guru_1'), teacherName: 'Dewi Kartika, S.Pd.SD.', weeklyHours: 6, kkm: 75 },
        { id: pid('sub_pkn'), code: 'PPKN-SD', name: 'Pendidikan Pancasila', category: 'Wajib', teacherId: pid('emp_guru_1'), teacherName: 'Dewi Kartika, S.Pd.SD.', weeklyHours: 4, kkm: 75 },
      ],
      schedules: [
        { id: pid('sch_1'), classId: pid('cls_6_a'), className: 'VI Merdeka A', subjectId: pid('sub_mat'), subjectName: 'Matematika SD', teacherId: pid('emp_guru_2'), teacherName: 'Ahmad Hidayat, S.Pd.', dayOfWeek: 'Senin', startTime: '07:15', endTime: '08:30', room: 'Ruang 6A', academicYear: '2026/2027' },
        { id: pid('sch_2'), classId: pid('cls_6_a'), className: 'VI Merdeka A', subjectId: pid('sub_ipas'), subjectName: 'Ilmu Pengetahuan Alam & Sosial (IPAS)', teacherId: pid('emp_guru_3'), teacherName: 'Sri Wahyuni, M.Pd.', dayOfWeek: 'Senin', startTime: '08:45', endTime: '10:00', room: 'Ruang 6A', academicYear: '2026/2027' },
        { id: pid('sch_3'), classId: pid('cls_5_a'), className: 'V Merdeka A', subjectId: pid('sub_ind'), subjectName: 'Bahasa Indonesia', teacherId: pid('emp_guru_1'), teacherName: 'Dewi Kartika, S.Pd.SD.', dayOfWeek: 'Selasa', startTime: '07:15', endTime: '08:30', room: 'Ruang 5A', academicYear: '2026/2027' },
        { id: pid('sch_4'), classId: pid('cls_1_a'), className: 'I Merdeka A', subjectId: pid('sub_pkn'), subjectName: 'Pendidikan Pancasila', teacherId: pid('emp_guru_1'), teacherName: 'Dewi Kartika, S.Pd.SD.', dayOfWeek: 'Rabu', startTime: '07:15', endTime: '08:25', room: 'Ruang 1A', academicYear: '2026/2027' },
      ],
      students: [
        {
          id: pid('stu_1'), nis: '2024101', nisn: '0151001001', fullName: 'Kirana Azzahra Putri', gender: 'Perempuan',
          birthPlace: 'Jakarta', birthDate: '2014-04-12', religion: 'Islam', address: 'Jl. Dharmawangsa IV No. 11',
          phone: '081290010001', email: 'kirana.sd@siswa.sch.id', fatherName: 'Rendra Pratama', motherName: 'Sari Melati',
          guardianName: 'Rendra Pratama', parentOccupation: 'Karyawan BUMN', parentPhone: '081190010001', parentUid: uid, studentUid: uid,
          entryYear: '2024', classId: pid('cls_6_a'), className: 'VI Merdeka A', major: 'Fase C (Kelas 5-6)', status: 'Aktif',
          educationHistory: 'TK Pertiwi Kebayoran Baru',
        },
        {
          id: pid('stu_2'), nis: '2024102', nisn: '0151001002', fullName: 'Rafael Putra Pratama', gender: 'Laki-laki',
          birthPlace: 'Tangerang', birthDate: '2014-09-05', religion: 'Kristen', address: 'Jl. Wijaya IX No. 4',
          phone: '081290010002', email: 'rafael.sd@siswa.sch.id', fatherName: 'Daniel Pratama', motherName: 'Monica Lidia',
          guardianName: 'Daniel Pratama', parentOccupation: 'Pengusaha', parentPhone: '081190010002', parentUid: '', studentUid: '',
          entryYear: '2024', classId: pid('cls_6_a'), className: 'VI Merdeka A', major: 'Fase C (Kelas 5-6)', status: 'Aktif',
          educationHistory: 'TK Pelita Harapan',
        },
        {
          id: pid('stu_3'), nis: '2025108', nisn: '0161001003', fullName: 'Nayla Salsabila', gender: 'Perempuan',
          birthPlace: 'Depok', birthDate: '2015-11-20', religion: 'Islam', address: 'Jl. Panglima Polim V No. 15',
          phone: '081290010003', email: 'nayla.sd@siswa.sch.id', fatherName: 'Fauzan Hakim', motherName: 'Rina Marlina',
          guardianName: 'Fauzan Hakim', parentOccupation: 'Dokter', parentPhone: '081190010003', parentUid: '', studentUid: '',
          entryYear: '2025', classId: pid('cls_5_a'), className: 'V Merdeka A', major: 'Fase C (Kelas 5-6)', status: 'Aktif',
          educationHistory: 'TK Islam Al-Azhar 1',
        },
        {
          id: pid('stu_4'), nis: '2026101', nisn: '0191001004', fullName: 'Arka Maheswara', gender: 'Laki-laki',
          birthPlace: 'Jakarta', birthDate: '2019-07-08', religion: 'Islam', address: 'Jl. Barito II No. 22',
          phone: '081290010004', email: 'arka.sd@siswa.sch.id', fatherName: 'Bayu Maheswara', motherName: 'Nadia Utami',
          guardianName: 'Bayu Maheswara', parentOccupation: 'Desainer Grafis', parentPhone: '081190010004', parentUid: '', studentUid: '',
          entryYear: '2026', classId: pid('cls_1_a'), className: 'I Merdeka A', major: 'Fase A (Kelas 1-2)', status: 'Aktif',
          educationHistory: 'PAUD Tunas Harapan (Lulus 2026)',
        },
        {
          id: pid('stu_5'), nis: '2024115', nisn: '0171001005', fullName: 'Bintang Ramadhan', gender: 'Laki-laki',
          birthPlace: 'Bekasi', birthDate: '2017-01-17', religion: 'Islam', address: 'Jl. Melawai X No. 3',
          phone: '081290010005', email: 'bintang.sd@siswa.sch.id', fatherName: 'Dodi Kurniawan', motherName: 'Yuniarti',
          guardianName: 'Dodi Kurniawan', parentOccupation: 'Wiraswasta', parentPhone: '081190010005', parentUid: '', studentUid: '',
          entryYear: '2024', classId: pid('cls_3_b'), className: 'III Merdeka B', major: 'Fase B (Kelas 3-4)', status: 'Tidak Aktif',
          educationHistory: 'Pindah domisili sementara',
        },
      ],
      prevAttendanceClass: { id: pid('cls_5_a'), name: 'V Merdeka A' },
      currentAttendanceClass: { id: pid('cls_6_a'), name: 'VI Merdeka A' },
      prevFinanceTitle: 'Uang Kegiatan Semester Ganjil TA 2025/2026',
      prevFinanceIncomeTitle: 'Dana Bantuan Operasional Sekolah Dasar TA 2025/2026',
      prevFinanceExpenseTitle: 'Pengadaan Alat Peraga & Buku Tematik TA 2025/2026',
      currentFinanceActivityTitle: 'Biaya Outing Class & Pramuka Siaga',
      currentFinanceIncomeTitle: 'Dana Kegiatan & Pengembangan SD Angkatan 2026',
      currentFinanceExpenseTitle: 'Pembaruan Peralatan Olahraga & Kit Sains SD',
      elearningItems: [
        {
          id: pid('el_1'), itemType: 'Materi', title: 'Modul Pecahan Sederhana & Bangun Datar SD', subjectName: 'Matematika SD',
          classId: pid('cls_6_a'), className: 'VI Merdeka A', teacherName: 'Ahmad Hidayat, S.Pd.',
          description: 'Panduan bergambar operasi pecahan, luas persegi panjang, dan segitiga untuk kelas VI.',
          resourceType: 'PDF', resourceUrl: 'https://belajar.kemdikbud.go.id/modul-matematika-sd.pdf', dueDate: '', questions: [],
        },
        {
          id: pid('el_2'), itemType: 'Tugas', title: 'Proyek Pengamatan Siklus Air & Ekosistem Sekolah', subjectName: 'Ilmu Pengetahuan Alam & Sosial (IPAS)',
          classId: pid('cls_6_a'), className: 'VI Merdeka A', teacherName: 'Sri Wahyuni, M.Pd.',
          description: 'Buat poster atau catatan pengamatan sederhana mengenai siklus air dan tanaman di halaman rumah.',
          resourceType: 'Dokumen', resourceUrl: '', dueDate: '2026-12-08', questions: [],
        },
        {
          id: pid('el_3'), itemType: 'Kuis', title: 'Kuis Interaktif: Operasi Hitung Campuran & Satuan Panjang', subjectName: 'Matematika SD',
          classId: pid('cls_6_a'), className: 'VI Merdeka A', teacherName: 'Ahmad Hidayat, S.Pd.',
          description: 'Kuis latihan berhitung cepat lengkap dengan pembahasan langsung.',
          resourceType: 'CBT', resourceUrl: '', dueDate: '2026-12-10',
          questions: [
            'Hasil dari 250 + 175 - 125 adalah...|250|300|325|350|1|250 + 175 = 425, kemudian 425 - 125 = 300.',
            '2 kilometer sama dengan berapa meter?|20 meter|200 meter|2.000 meter|20.000 meter|2|1 km = 1.000 meter, jadi 2 km = 2.000 meter.',
            'Keliling persegi dengan panjang sisi 12 cm adalah...|24 cm|36 cm|48 cm|144 cm|2|Keliling persegi = 4 x sisi = 4 x 12 cm = 48 cm.',
          ],
        },
      ],
      grades: [
        {
          id: pid('grd_1'), studentId: pid('stu_1'), studentName: 'Kirana Azzahra Putri', nis: '2024101',
          classId: pid('cls_6_a'), className: 'VI Merdeka A', subjectId: pid('sub_mat'), subjectName: 'Matematika SD',
          tugas: 92, harian: 90, praktik: 88, proyek: 91, uts: 89, uas: 93,
          finalScore: 90.6, predicate: 'A', competencyDesc: 'Sangat baik dalam menghitung pecahan, perbandingan, dan keliling bangun datar.',
          attitude: 'Sangat Baik', extracurricularNote: 'Pramuka Siaga (A)', homeroomNote: 'Rajin membantu teman dan aktif bertanya di kelas.',
          validationStatus: 'Disetujui Kepala Sekolah', parentUid: uid, studentUid: uid,
        },
        {
          id: pid('grd_2'), studentId: pid('stu_1'), studentName: 'Kirana Azzahra Putri', nis: '2024101',
          classId: pid('cls_6_a'), className: 'VI Merdeka A', subjectId: pid('sub_ipas'), subjectName: 'Ilmu Pengetahuan Alam & Sosial (IPAS)',
          tugas: 89, harian: 88, praktik: 92, proyek: 90, uts: 87, uas: 90,
          finalScore: 89.2, predicate: 'A', competencyDesc: 'Mampu menjelaskan hubungan ekosistem dan perubahan wujud benda melalui eksperimen.',
          attitude: 'Sangat Baik', extracurricularNote: 'Dokter Kecil (A)', homeroomNote: 'Antusias saat praktik sains di taman sekolah.',
          validationStatus: 'Disetujui Wali Kelas', parentUid: uid, studentUid: uid,
        },
        {
          id: pid('grd_3'), studentId: pid('stu_2'), studentName: 'Rafael Putra Pratama', nis: '2024102',
          classId: pid('cls_6_a'), className: 'VI Merdeka A', subjectId: pid('sub_mat'), subjectName: 'Matematika SD',
          tugas: 84, harian: 83, praktik: 82, proyek: 85, uts: 80, uas: 84,
          finalScore: 82.9, predicate: 'B', competencyDesc: 'Mampu menyelesaikan soal cerita penjumlahan dan perkalian bilangan bulat.',
          attitude: 'Baik', extracurricularNote: 'Drumband (A)', homeroomNote: 'Terus berlatih soal cerita pecahan.',
          validationStatus: 'Draft', parentUid: '', studentUid: '',
        },
      ],
      books: [
        { id: pid('book_1'), isbn: '978-602-244-201-1', title: 'Matematika Kurikulum Merdeka SD/MI Kelas VI', category: 'Pelajaran', author: 'Tim Kemendikbudristek', publisher: 'Pusat Perbukuan', year: 2025, stock: 45, availableStock: 40, shelfCode: 'SD-A1' },
        { id: pid('book_2'), isbn: '978-602-424-202-8', title: 'Kumpulan Cerita Rakyat & Fabel Nusantara', category: 'Literasi Anak', author: 'Murti Bunanta', publisher: 'Balai Pustaka', year: 2023, stock: 24, availableStock: 21, shelfCode: 'SD-B2' },
        { id: pid('book_3'), isbn: '978-602-038-203-5', title: 'Ensiklopedia Sains Pertamaku: Bumi & Antariksa', category: 'Referensi Anak', author: 'Larasati Dewi', publisher: 'Bhuana Ilmu', year: 2024, stock: 18, availableStock: 16, shelfCode: 'SD-C1' },
      ],
      inventory: [
        { id: pid('inv_1'), code: 'SD-IPA-001', name: 'Kit Alat Peraga Sains & Matematika SD', category: 'Alat Peraga', quantity: 20, condition: 'Baik', location: 'Gudang Alat Peraga', purchaseYear: 2025, assetValue: 48000000, maintenanceHistory: 'Pemeriksaan kelengkapan kit semester ganjil 2026' },
        { id: pid('inv_2'), code: 'SD-KLS-010', name: 'Proyektor Pembelajaran Kelas SD', category: 'Media Pembelajaran', quantity: 14, condition: 'Baik', location: 'Ruang Kelas I - VI', purchaseYear: 2024, assetValue: 84000000, maintenanceHistory: 'Servis rutin Oktober 2026' },
        { id: pid('inv_3'), code: 'SD-SEN-003', name: 'Set Instrumen Drumband & Angklung SD', category: 'Alat Seni & Ekskul', quantity: 28, condition: 'Baik', location: 'Ruang Kesenian', purchaseYear: 2023, assetValue: 36000000, maintenanceHistory: 'Penyeteman rutin September 2026' },
      ],
      admissions: [
        {
          id: pid('ppdb_1'), registrationNo: 'PPDB-SD-2026-0011', fullName: 'Alifandra Zaki', nisn: '0201122334',
          gender: 'Laki-laki', birthDate: '2020-02-14', originSchool: 'TK Pertiwi Jakarta Selatan',
          parentName: 'Haryanto Kusumo', parentPhone: '081355667788', parentEmail: 'haryanto.k@gmail.com',
          desiredMajor: 'Umum', documentStatus: 'Terverifikasi', adminScore: 95, academicScore: 90, status: 'Lulus Seleksi',
        },
        {
          id: pid('ppdb_2'), registrationNo: 'PPDB-SD-2026-0012', fullName: 'Clarissa Putri Anjani', nisn: '0201122335',
          gender: 'Perempuan', birthDate: '2020-05-22', originSchool: 'RA Al-Fajar',
          parentName: 'Indra Anjani', parentPhone: '081255667799', parentEmail: 'indra.anjani@gmail.com',
          desiredMajor: 'Bilingual', documentStatus: 'Lengkap', adminScore: 88, academicScore: 87, status: 'Lolos Administrasi',
        },
      ],
      extracurriculars: [
        { id: pid('eks_1'), name: 'Pramuka Siaga & Penggalang SD', coachName: 'Ahmad Hidayat, S.Pd.', scheduleDay: 'Jumat', scheduleTime: '13:30 - 15:00', location: 'Lapangan Sekolah', memberCount: 72, membersNote: 'Wajib Kelas III - VI', achievements: 'Juara 1 Pesta Siaga Tingkat Kecamatan 2026' },
        { id: pid('eks_2'), name: 'Drumband Gita Harapan SD', coachName: 'Dewi Kartika, S.Pd.SD.', scheduleDay: 'Sabtu', scheduleTime: '08:30 - 10:30', location: 'Halaman Utama', memberCount: 38, membersNote: 'Tim Mayoret, Snare & Pianika', achievements: 'Juara Harapan 1 Festival Drumband SD DKI 2026' },
        { id: pid('eks_3'), name: 'Dokter Kecil & Kader UKS', coachName: 'Sri Wahyuni, M.Pd.', scheduleDay: 'Rabu', scheduleTime: '13:00 - 14:15', location: 'Ruang UKS', memberCount: 24, membersNote: 'Perwakilan Kelas IV - VI', achievements: 'Sekolah Sehat Tingkat Kota Jakarta Selatan 2026' },
      ],
      announcements: [
        {
          id: pid('ann_1'), type: 'Pengumuman', title: 'Pelaksanaan Sumatif Akhir Semester (SAS) Ganjil SD 2026/2027',
          content: 'Sumatif Akhir Semester Ganjil Kelas I hingga VI dilaksanakan mulai 7 Desember 2026. Mohon orang tua mendampingi persiapan belajar anak di rumah.',
          audience: 'Semua', eventDate: '2026-12-07', channel: 'Aplikasi', senderName: 'Kepala Sekolah SD',
        },
        {
          id: pid('ann_2'), type: 'Kegiatan', title: 'Pembagian Rapor & Pertemuan Orang Tua SD Semester Ganjil',
          content: 'Mengundang Bapak/Ibu orang tua murid Kelas I – VI untuk mengambil rapor dan konsultasi tumbuh kembang anak bersama guru kelas.',
          audience: 'Orang Tua', eventDate: '2026-12-19', channel: 'WhatsApp', senderName: 'Wali Kelas VI Merdeka A',
        },
        {
          id: pid('ann_3'), type: 'Pesan', title: 'Buku Penghubung: Kegiatan Outing Class Edukasi Kebun Raya',
          content: 'Kepada orang tua Ananda Kirana Azzahra Putri, mohon menyiapkan bekal sehat dan seragam olahraga untuk kegiatan outing class hari Rabu.',
          audience: 'Orang Tua', eventDate: '2026-12-02', channel: 'Email', senderName: 'Sri Wahyuni, M.Pd.',
        },
      ],
    };
  }

  if (unit.level === 'SMP') {
    return {
      classes: [
        { id: pid('cls_7_a'), name: 'VII A', level: '7', major: 'Reguler', homeroomTeacherId: pid('emp_guru_1'), homeroomTeacherName: 'Rina Kusumawati, S.Pd.', academicYear: '2026/2027', capacity: 34, room: 'Ruang 701' },
        { id: pid('cls_8_a'), name: 'VIII A', level: '8', major: 'Reguler', homeroomTeacherId: pid('emp_guru_2'), homeroomTeacherName: 'Hendra Gunawan, M.Pd.', academicYear: '2026/2027', capacity: 34, room: 'Ruang 801' },
        { id: pid('cls_9_a'), name: 'IX A', level: '9', major: 'Olimpiade Sains', homeroomTeacherId: pid('emp_guru_3'), homeroomTeacherName: 'Lestari Puspita, S.Si.', academicYear: '2026/2027', capacity: 32, room: 'Ruang 901' },
        { id: pid('cls_9_b'), name: 'IX B', level: '9', major: 'Bilingual', homeroomTeacherId: pid('emp_guru_1'), homeroomTeacherName: 'Rina Kusumawati, S.Pd.', academicYear: '2026/2027', capacity: 32, room: 'Ruang 902' },
      ],
      employees: [
        {
          id: pid('emp_guru_1'), nip: '198702142012012011', type: 'Guru', fullName: 'Rina Kusumawati, S.Pd.', position: 'Wali Kelas VII A',
          subjects: 'Bahasa Inggris & Literasi SMP', lastEducation: 'S1 Pendidikan Bahasa Inggris UNJ', employmentStatus: 'PNS', phone: '081271022001',
          email: 'rina.k@smpn-cendekia.sch.id', address: 'Jl. Pejaten Barat No. 18', workHistory: '2012-sekarang: Guru Bahasa Inggris SMP',
          baseSalary: 4950000, allowance: 1050000, leaveDaysRemaining: 11, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_guru_2'), nip: '198308292010011009', type: 'Guru', fullName: 'Hendra Gunawan, M.Pd.', position: 'Wali Kelas VIII A',
          subjects: 'Matematika SMP', lastEducation: 'S2 Pendidikan Matematika UPI', employmentStatus: 'PNS', phone: '081371022002',
          email: 'hendra.g@smpn-cendekia.sch.id', address: 'Jl. Ragunan Raya No. 7', workHistory: '2010-sekarang: Guru Matematika SMP',
          baseSalary: 5300000, allowance: 1200000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_guru_3'), nip: '199004052015022006', type: 'Guru', fullName: 'Lestari Puspita, S.Si.', position: 'Wali Kelas IX A',
          subjects: 'IPA Terpadu (Fisika & Biologi)', lastEducation: 'S1 Pendidikan IPA UNNES', employmentStatus: 'PPPK', phone: '081571022003',
          email: 'lestari.p@smpn-cendekia.sch.id', address: 'Jl. Lenteng Agung No. 40', workHistory: '2015-sekarang: Guru IPA & Pembina OSN SMP',
          baseSalary: 4700000, allowance: 1000000, leaveDaysRemaining: 10, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_tu_1'), nip: '199209122019031005', type: 'Tenaga Kependidikan', fullName: 'Teguh Prasetyo, A.Md.', position: 'Staff Tata Usaha SMP',
          subjects: 'Administrasi Akademik & Aset', lastEducation: 'D3 Administrasi Perkantoran', employmentStatus: 'Tetap Yayasan', phone: '085671022004',
          email: 'teguh.tu@smpn-cendekia.sch.id', address: 'Jl. Jatipadang No. 12', workHistory: '2019-sekarang: Staff TU SMP',
          baseSalary: 3700000, allowance: 700000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
        },
      ],
      subjects: [
        { id: pid('sub_mat'), code: 'MAT-SMP', name: 'Matematika SMP', category: 'Wajib', teacherId: pid('emp_guru_2'), teacherName: 'Hendra Gunawan, M.Pd.', weeklyHours: 5, kkm: 75 },
        { id: pid('sub_ipa'), code: 'IPA-SMP', name: 'IPA Terpadu', category: 'Wajib', teacherId: pid('emp_guru_3'), teacherName: 'Lestari Puspita, S.Si.', weeklyHours: 5, kkm: 75 },
        { id: pid('sub_ing'), code: 'ING-SMP', name: 'Bahasa Inggris', category: 'Wajib', teacherId: pid('emp_guru_1'), teacherName: 'Rina Kusumawati, S.Pd.', weeklyHours: 4, kkm: 75 },
        { id: pid('sub_ips'), code: 'IPS-SMP', name: 'IPS Terpadu', category: 'Wajib', teacherId: pid('emp_guru_1'), teacherName: 'Rina Kusumawati, S.Pd.', weeklyHours: 4, kkm: 76 },
      ],
      schedules: [
        { id: pid('sch_1'), classId: pid('cls_9_a'), className: 'IX A', subjectId: pid('sub_mat'), subjectName: 'Matematika SMP', teacherId: pid('emp_guru_2'), teacherName: 'Hendra Gunawan, M.Pd.', dayOfWeek: 'Senin', startTime: '07:15', endTime: '08:45', room: 'Ruang 901', academicYear: '2026/2027' },
        { id: pid('sch_2'), classId: pid('cls_9_a'), className: 'IX A', subjectId: pid('sub_ipa'), subjectName: 'IPA Terpadu', teacherId: pid('emp_guru_3'), teacherName: 'Lestari Puspita, S.Si.', dayOfWeek: 'Senin', startTime: '09:00', endTime: '10:30', room: 'Lab IPA SMP', academicYear: '2026/2027' },
        { id: pid('sch_3'), classId: pid('cls_8_a'), className: 'VIII A', subjectId: pid('sub_ing'), subjectName: 'Bahasa Inggris', teacherId: pid('emp_guru_1'), teacherName: 'Rina Kusumawati, S.Pd.', dayOfWeek: 'Selasa', startTime: '07:15', endTime: '08:45', room: 'Ruang 801', academicYear: '2026/2027' },
        { id: pid('sch_4'), classId: pid('cls_7_a'), className: 'VII A', subjectId: pid('sub_ips'), subjectName: 'IPS Terpadu', teacherId: pid('emp_guru_1'), teacherName: 'Rina Kusumawati, S.Pd.', dayOfWeek: 'Rabu', startTime: '08:00', endTime: '09:30', room: 'Ruang 701', academicYear: '2026/2027' },
      ],
      students: [
        {
          id: pid('stu_1'), nis: '2024201', nisn: '0112002001', fullName: 'Zahra Aulia Ramadhani', gender: 'Perempuan',
          birthPlace: 'Jakarta', birthDate: '2012-03-19', religion: 'Islam', address: 'Jl. Jatipadang Raya No. 25',
          phone: '081290020001', email: 'zahra.smp@siswa.sch.id', fatherName: 'Taufik Hidayat', motherName: 'Nadia Safitri',
          guardianName: 'Taufik Hidayat', parentOccupation: 'Manajer Operasional', parentPhone: '081190020001', parentUid: uid, studentUid: uid,
          entryYear: '2024', classId: pid('cls_9_a'), className: 'IX A', major: 'Olimpiade Sains', status: 'Aktif',
          educationHistory: 'SDN Pasar Minggu 01 Pagi (Lulus 2024)',
        },
        {
          id: pid('stu_2'), nis: '2024202', nisn: '0112002002', fullName: 'Kevin Jonathan Wijaya', gender: 'Laki-laki',
          birthPlace: 'Jakarta', birthDate: '2012-08-11', religion: 'Katolik', address: 'Jl. TB Simatupang Kav. 14',
          phone: '081290020002', email: 'kevin.smp@siswa.sch.id', fatherName: 'Antonius Wijaya', motherName: 'Clara Susanti',
          guardianName: 'Antonius Wijaya', parentOccupation: 'Akuntan', parentPhone: '081190020002', parentUid: '', studentUid: '',
          entryYear: '2024', classId: pid('cls_9_a'), className: 'IX A', major: 'Olimpiade Sains', status: 'Aktif',
          educationHistory: 'SD Tarakanita 5 (Lulus 2024)',
        },
        {
          id: pid('stu_3'), nis: '2025209', nisn: '0122002003', fullName: 'Mutiara Khairunnisa', gender: 'Perempuan',
          birthPlace: 'Bogor', birthDate: '2013-02-27', religion: 'Islam', address: 'Jl. Kebagusan Dalam No. 9',
          phone: '081290020003', email: 'mutiara.smp@siswa.sch.id', fatherName: 'Ridwan Kamil', motherName: 'Siti Aminah',
          guardianName: 'Ridwan Kamil', parentOccupation: 'ASN', parentPhone: '081190020003', parentUid: '', studentUid: '',
          entryYear: '2025', classId: pid('cls_8_a'), className: 'VIII A', major: 'Reguler', status: 'Aktif',
          educationHistory: 'MIN 4 Jakarta Selatan (Lulus 2025)',
        },
        {
          id: pid('stu_4'), nis: '2026204', nisn: '0142002004', fullName: 'Galang Prakoso', gender: 'Laki-laki',
          birthPlace: 'Jakarta', birthDate: '2014-05-14', religion: 'Islam', address: 'Jl. Jagakarsa Raya No. 32',
          phone: '081290020004', email: 'galang.smp@siswa.sch.id', fatherName: 'Hadi Prakoso', motherName: 'Lina Marlina',
          guardianName: 'Hadi Prakoso', parentOccupation: 'Teknisi Sipil', parentPhone: '081190020004', parentUid: '', studentUid: '',
          entryYear: '2026', classId: pid('cls_7_a'), className: 'VII A', major: 'Reguler', status: 'Aktif',
          educationHistory: 'SDN Kebagusan 03 (Lulus 2026)',
        },
        {
          id: pid('stu_5'), nis: '2024218', nisn: '0112002005', fullName: 'Fikri Alamsyah', gender: 'Laki-laki',
          birthPlace: 'Bekasi', birthDate: '2012-10-29', religion: 'Islam', address: 'Jl. Raya Tanjung Barat No. 5',
          phone: '081290020005', email: 'fikri.smp@siswa.sch.id', fatherName: 'Darmawan', motherName: 'Fitriyani',
          guardianName: 'Darmawan', parentOccupation: 'Wiraswasta', parentPhone: '081190020005', parentUid: '', studentUid: '',
          entryYear: '2024', classId: pid('cls_9_b'), className: 'IX B', major: 'Bilingual', status: 'Tidak Aktif',
          educationHistory: 'SDN 05 Pagi (Mutasi Sementara)',
        },
      ],
      prevAttendanceClass: { id: pid('cls_8_a'), name: 'VIII A' },
      currentAttendanceClass: { id: pid('cls_9_a'), name: 'IX A' },
      prevFinanceTitle: 'Kegiatan LDKS & Pembinaan OSN SMP TA 2025/2026',
      prevFinanceIncomeTitle: 'Dana Pengembangan Pendidikan SMP Angkatan 2025',
      prevFinanceExpenseTitle: 'Pemeliharaan Lab IPA & Ruang Kelas SMP TA 2025/2026',
      currentFinanceActivityTitle: 'Biaya Try Out Asesmen Nasional & Study Wisata SMP',
      currentFinanceIncomeTitle: 'Pelunasan Dana Sarana SMP Angkatan 2026',
      currentFinanceExpenseTitle: 'Pengadaan Alat Praktikum Optik & Biologi SMP',
      elearningItems: [
        {
          id: pid('el_1'), itemType: 'Materi', title: 'Modul Persamaan Linear & Teorema Pythagoras SMP', subjectName: 'Matematika SMP',
          classId: pid('cls_9_a'), className: 'IX A', teacherName: 'Hendra Gunawan, M.Pd.',
          description: 'Ringkasan materi teorema Pythagoras, sistem persamaan dua variabel, dan latihan soal ASPD.',
          resourceType: 'PDF', resourceUrl: 'https://belajar.kemdikbud.go.id/modul-pythagoras-smp.pdf', dueDate: '', questions: [],
        },
        {
          id: pid('el_2'), itemType: 'Tugas', title: 'Laporan Uji Zat Makanan & Sistem Pencernaan Manusia', subjectName: 'IPA Terpadu',
          classId: pid('cls_9_a'), className: 'IX A', teacherName: 'Lestari Puspita, S.Si.',
          description: 'Susun hasil uji amilum, glukosa, dan protein dari praktikum lab IPA beserta kesimpulannya.',
          resourceType: 'Dokumen', resourceUrl: '', dueDate: '2026-12-08', questions: [],
        },
        {
          id: pid('el_3'), itemType: 'Kuis', title: 'Kuis CBT: Teorema Pythagoras & Persamaan Garis', subjectName: 'Matematika SMP',
          classId: pid('cls_9_a'), className: 'IX A', teacherName: 'Hendra Gunawan, M.Pd.',
          description: 'Kuis objektif persiapan penilaian akhir semester SMP dengan pembahasan otomatis.',
          resourceType: 'CBT', resourceUrl: '', dueDate: '2026-12-10',
          questions: [
            'Sebuah segitiga siku-siku memiliki sisi tegak 6 cm dan 8 cm. Panjang sisi miringnya adalah...|10 cm|12 cm|14 cm|48 cm|0|c = sqrt(6^2 + 8^2) = sqrt(36 + 64) = 10 cm.',
            'Gradien garis dengan persamaan y = 4x - 7 adalah...|-7|4|7|11|1|Pada y = mx + c, koefisien x adalah gradien m = 4.',
            'Himpunan penyelesaian dari 2x + 4 = 14 adalah...|3|4|5|7|2|2x = 10 sehingga x = 5.',
          ],
        },
      ],
      grades: [
        {
          id: pid('grd_1'), studentId: pid('stu_1'), studentName: 'Zahra Aulia Ramadhani', nis: '2024201',
          classId: pid('cls_9_a'), className: 'IX A', subjectId: pid('sub_mat'), subjectName: 'Matematika SMP',
          tugas: 91, harian: 89, praktik: 88, proyek: 93, uts: 90, uas: 92,
          finalScore: 90.6, predicate: 'A', competencyDesc: 'Sangat baik dalam menerapkan teorema Pythagoras dan fungsi kuadrat pada soal kontekstual.',
          attitude: 'Sangat Baik', extracurricularNote: 'PMR Madya (A)', homeroomNote: 'Konsisten menjaga capaian akademik terbaik di kelas IX.',
          validationStatus: 'Disetujui Kepala Sekolah', parentUid: uid, studentUid: uid,
        },
        {
          id: pid('grd_2'), studentId: pid('stu_1'), studentName: 'Zahra Aulia Ramadhani', nis: '2024201',
          classId: pid('cls_9_a'), className: 'IX A', subjectId: pid('sub_ipa'), subjectName: 'IPA Terpadu',
          tugas: 88, harian: 87, praktik: 91, proyek: 89, uts: 86, uas: 89,
          finalScore: 88.2, predicate: 'B', competencyDesc: 'Terampil melaksanakan percobaan listrik statis dan menganalisis pewarisan sifat.',
          attitude: 'Sangat Baik', extracurricularNote: 'KIR SMP (A)', homeroomNote: 'Aktif dalam diskusi kelompok praktikum IPA.',
          validationStatus: 'Disetujui Wali Kelas', parentUid: uid, studentUid: uid,
        },
        {
          id: pid('grd_3'), studentId: pid('stu_2'), studentName: 'Kevin Jonathan Wijaya', nis: '2024202',
          classId: pid('cls_9_a'), className: 'IX A', subjectId: pid('sub_mat'), subjectName: 'Matematika SMP',
          tugas: 85, harian: 83, praktik: 81, proyek: 84, uts: 82, uas: 85,
          finalScore: 83.4, predicate: 'B', competencyDesc: 'Baik dalam aljabar linear dan perhitungan bangun ruang sisi lengkung.',
          attitude: 'Baik', extracurricularNote: 'Basket SMP (A)', homeroomNote: 'Tingkatkan ketelitian dalam membaca soal uraian.',
          validationStatus: 'Draft', parentUid: '', studentUid: '',
        },
      ],
      books: [
        { id: pid('book_1'), isbn: '978-602-244-301-1', title: 'IPA Terpadu Kurikulum Merdeka SMP/MTs Kelas IX', category: 'Pelajaran', author: 'Dr. Siti Zubaidah', publisher: 'Kemendikbudristek', year: 2025, stock: 38, availableStock: 33, shelfCode: 'SMP-A1' },
        { id: pid('book_2'), isbn: '978-602-424-302-9', title: 'Atlas Lengkap Indonesia & Dunia Edisi SMP', category: 'Referensi', author: 'Tim Geografi Nusantara', publisher: 'Erlangga', year: 2024, stock: 22, availableStock: 19, shelfCode: 'SMP-B1' },
        { id: pid('book_3'), isbn: '978-602-038-303-2', title: 'English Grammar & Reading Practice for Junior High', category: 'Bahasa', author: 'Rina Kusumawati', publisher: 'Gramedia Edu', year: 2024, stock: 26, availableStock: 23, shelfCode: 'SMP-C2' },
      ],
      inventory: [
        { id: pid('inv_1'), code: 'SMP-LAB-001', name: 'Set Mikroskop & Preparat Lab IPA SMP', category: 'Alat Laboratorium', quantity: 16, condition: 'Baik', location: 'Lab IPA SMP', purchaseYear: 2025, assetValue: 64000000, maintenanceHistory: 'Kalibrasi lensa September 2026' },
        { id: pid('inv_2'), code: 'SMP-KLS-011', name: 'Smart TV & Proyektor Kelas SMP', category: 'Media Pembelajaran', quantity: 15, condition: 'Baik', location: 'Ruang VII - IX', purchaseYear: 2024, assetValue: 105000000, maintenanceHistory: 'Pemeriksaan kabel HDMI Oktober 2026' },
        { id: pid('inv_3'), code: 'SMP-IT-004', name: 'Komputer Lab TIK SMP', category: 'Elektronik & IT', quantity: 28, condition: 'Baik', location: 'Lab Komputer SMP', purchaseYear: 2024, assetValue: 196000000, maintenanceHistory: 'Update antivirus & sistem CBT November 2026' },
      ],
      admissions: [
        {
          id: pid('ppdb_1'), registrationNo: 'PPDB-SMP-2026-0021', fullName: 'Naufal Hakim Saputra', nisn: '0143344551',
          gender: 'Laki-laki', birthDate: '2014-03-08', originSchool: 'SDN Ragunan 08 Pagi',
          parentName: 'Agung Saputra', parentPhone: '081366778899', parentEmail: 'agung.saputra@gmail.com',
          desiredMajor: 'Olimpiade Sains', documentStatus: 'Terverifikasi', adminScore: 93, academicScore: 91, status: 'Lulus Seleksi',
        },
        {
          id: pid('ppdb_2'), registrationNo: 'PPDB-SMP-2026-0022', fullName: 'Salsabila Khoirunnisa', nisn: '0143344552',
          gender: 'Perempuan', birthDate: '2014-07-19', originSchool: 'SDIT Al-Hikmah',
          parentName: 'Yusuf Maulana', parentPhone: '081266778800', parentEmail: 'yusuf.maulana@gmail.com',
          desiredMajor: 'Bilingual', documentStatus: 'Lengkap', adminScore: 87, academicScore: 86, status: 'Lolos Administrasi',
        },
      ],
      extracurriculars: [
        { id: pid('eks_1'), name: 'Pramuka Penggalang Garuda SMP', coachName: 'Hendra Gunawan, M.Pd.', scheduleDay: 'Jumat', scheduleTime: '14:00 - 16:00', location: 'Lapangan SMP', memberCount: 58, membersNote: 'Pasukan Inti Kelas VII & VIII', achievements: 'Juara Umum Jambore Ranting Jakarta Selatan 2026' },
        { id: pid('eks_2'), name: 'Palang Merah Remaja (PMR Madya)', coachName: 'Lestari Puspita, S.Si.', scheduleDay: 'Rabu', scheduleTime: '14:30 - 16:00', location: 'Ruang UKS SMP', memberCount: 30, membersNote: 'Tim Pertolongan Pertama & Kesehatan Remaja', achievements: 'Juara 2 Lomba Tandu & PP Tingkat Kota 2026' },
        { id: pid('eks_3'), name: 'English Club & Debate SMP', coachName: 'Rina Kusumawati, S.Pd.', scheduleDay: 'Sabtu', scheduleTime: '09:00 - 11:00', location: 'Ruang Bahasa', memberCount: 25, membersNote: 'Storytelling & Debate Junior', achievements: 'Finalis Junior English Olympiad DKI 2026' },
      ],
      announcements: [
        {
          id: pid('ann_1'), type: 'Pengumuman', title: 'Pelaksanaan Penilaian Akhir Semester (PAS) Ganjil SMP 2026/2027',
          content: 'Penilaian Akhir Semester Ganjil Kelas VII, VIII, dan IX dimulai pada 7 Desember 2026 menggunakan sistem CBT sekolah.',
          audience: 'Semua', eventDate: '2026-12-07', channel: 'Aplikasi', senderName: 'Wakil Kepala Bidang Kurikulum SMP',
        },
        {
          id: pid('ann_2'), type: 'Kegiatan', title: 'Pertemuan Wali Murid & Pembagian Rapor SMP Semester Ganjil',
          content: 'Mengundang orang tua/wali murid Kelas VII–IX menghadiri pembagian rapor sekaligus sosialisasi Asesmen Nasional untuk kelas VIII dan IX.',
          audience: 'Orang Tua', eventDate: '2026-12-19', channel: 'WhatsApp', senderName: 'Kepala Sekolah SMP',
        },
        {
          id: pid('ann_3'), type: 'Pesan', title: 'Undangan Pembinaan Tim Olimpiade IPA & Matematika SMP',
          content: 'Kepada orang tua Ananda Zahra Aulia Ramadhani, mohon izin untuk jadwal bimbingan tambahan OSN SMP setiap hari Kamis pukul 14.30 WIB.',
          audience: 'Orang Tua', eventDate: '2026-12-03', channel: 'Email', senderName: 'Lestari Puspita, S.Si.',
        },
      ],
    };
  }

  if (unit.level === 'SMK') {
    return {
      classes: [
        { id: pid('cls_10_rpl1'), name: 'X RPL 1', level: '10', major: 'RPL (Rekayasa Perangkat Lunak)', homeroomTeacherId: pid('emp_guru_1'), homeroomTeacherName: 'Andi Wijaya, S.Kom., M.T.', academicYear: '2026/2027', capacity: 36, room: 'Lab RPL 1' },
        { id: pid('cls_11_tkj1'), name: 'XI TKJ 1', level: '11', major: 'TKJ (Teknik Komputer & Jaringan)', homeroomTeacherId: pid('emp_guru_2'), homeroomTeacherName: 'Darma Putra, S.T.', academicYear: '2026/2027', capacity: 36, room: 'Lab Jaringan' },
        { id: pid('cls_12_rpl1'), name: 'XII RPL 1', level: '12', major: 'RPL (Rekayasa Perangkat Lunak)', homeroomTeacherId: pid('emp_guru_1'), homeroomTeacherName: 'Andi Wijaya, S.Kom., M.T.', academicYear: '2026/2027', capacity: 34, room: 'Studio Software' },
        { id: pid('cls_12_akl1'), name: 'XII AKL 1', level: '12', major: 'AKL (Akuntansi & Keuangan Lembaga)', homeroomTeacherId: pid('emp_guru_3'), homeroomTeacherName: 'Novianti Rahma, S.E., Ak.', academicYear: '2026/2027', capacity: 34, room: 'Lab Akuntansi' },
      ],
      employees: [
        {
          id: pid('emp_guru_1'), nip: '198609142011011006', type: 'Guru', fullName: 'Andi Wijaya, S.Kom., M.T.', position: 'Kaprog & Wali Kelas XII RPL 1',
          subjects: 'Pemrograman Web & Basis Data', lastEducation: 'S2 Teknik Informatika ITS', employmentStatus: 'PNS', phone: '081272033001',
          email: 'andi.wijaya@smkn-teknokarya.sch.id', address: 'Jl. Buaran Raya No. 16', workHistory: '2011-sekarang: Guru Produktif RPL SMK',
          baseSalary: 5600000, allowance: 1450000, leaveDaysRemaining: 10, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_guru_2'), nip: '198407082010011012', type: 'Guru', fullName: 'Darma Putra, S.T.', position: 'Kaprog & Wali Kelas XI TKJ 1',
          subjects: 'Administrasi Infrastruktur Jaringan', lastEducation: 'S1 Teknik Elektro UNDIP', employmentStatus: 'PNS', phone: '081372033002',
          email: 'darma.putra@smkn-teknokarya.sch.id', address: 'Jl. Radin Inten II No. 24', workHistory: '2010-sekarang: Guru Produktif TKJ & Asesor LSP',
          baseSalary: 5400000, allowance: 1350000, leaveDaysRemaining: 11, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_guru_3'), nip: '198912012015032007', type: 'Guru', fullName: 'Novianti Rahma, S.E., Ak.', position: 'Kaprog & Wali Kelas XII AKL 1',
          subjects: 'Akuntansi Keuangan Lembaga & Pajak', lastEducation: 'S1 Akuntansi UNPAD', employmentStatus: 'PPPK', phone: '081572033003',
          email: 'novianti.r@smkn-teknokarya.sch.id', address: 'Jl. Klender Timur No. 5', workHistory: '2015-sekarang: Guru Produktif Akuntansi SMK',
          baseSalary: 4950000, allowance: 1150000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
        },
        {
          id: pid('emp_tu_1'), nip: '199010192018021004', type: 'Tenaga Kependidikan', fullName: 'Ilham Saputra, S.Kom.', position: 'Koordinator BKK, PKL & TU SMK',
          subjects: 'Hubungan Industri & Administrasi Vokasi', lastEducation: 'S1 Sistem Informasi', employmentStatus: 'Tetap Yayasan', phone: '085672033004',
          email: 'ilham.bkk@smkn-teknokarya.sch.id', address: 'Jl. Pondok Kopi No. 19', workHistory: '2018-sekarang: Koordinator PKL & Operator SMK',
          baseSalary: 4100000, allowance: 850000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
        },
      ],
      subjects: [
        { id: pid('sub_rpl'), code: 'RPL-301', name: 'Pemrograman Web & Perangkat Lunak', category: 'Kejuruan Produktif', teacherId: pid('emp_guru_1'), teacherName: 'Andi Wijaya, S.Kom., M.T.', weeklyHours: 8, kkm: 78 },
        { id: pid('sub_tkj'), code: 'TKJ-201', name: 'Administrasi Infrastruktur Jaringan', category: 'Kejuruan Produktif', teacherId: pid('emp_guru_2'), teacherName: 'Darma Putra, S.T.', weeklyHours: 8, kkm: 78 },
        { id: pid('sub_akl'), code: 'AKL-301', name: 'Akuntansi Keuangan & Perpajakan', category: 'Kejuruan Produktif', teacherId: pid('emp_guru_3'), teacherName: 'Novianti Rahma, S.E., Ak.', weeklyHours: 6, kkm: 76 },
        { id: pid('sub_mat'), code: 'MAT-SMK', name: 'Matematika Terapan Vokasi', category: 'Umum / Adaptif', teacherId: pid('emp_guru_1'), teacherName: 'Andi Wijaya, S.Kom., M.T.', weeklyHours: 4, kkm: 75 },
      ],
      schedules: [
        { id: pid('sch_1'), classId: pid('cls_12_rpl1'), className: 'XII RPL 1', subjectId: pid('sub_rpl'), subjectName: 'Pemrograman Web & Perangkat Lunak', teacherId: pid('emp_guru_1'), teacherName: 'Andi Wijaya, S.Kom., M.T.', dayOfWeek: 'Senin', startTime: '07:30', endTime: '10:00', room: 'Studio Software', academicYear: '2026/2027' },
        { id: pid('sch_2'), classId: pid('cls_11_tkj1'), className: 'XI TKJ 1', subjectId: pid('sub_tkj'), subjectName: 'Administrasi Infrastruktur Jaringan', teacherId: pid('emp_guru_2'), teacherName: 'Darma Putra, S.T.', dayOfWeek: 'Senin', startTime: '10:15', endTime: '12:45', room: 'Lab Jaringan', academicYear: '2026/2027' },
        { id: pid('sch_3'), classId: pid('cls_12_akl1'), className: 'XII AKL 1', subjectId: pid('sub_akl'), subjectName: 'Akuntansi Keuangan & Perpajakan', teacherId: pid('emp_guru_3'), teacherName: 'Novianti Rahma, S.E., Ak.', dayOfWeek: 'Selasa', startTime: '07:30', endTime: '09:30', room: 'Lab Akuntansi', academicYear: '2026/2027' },
        { id: pid('sch_4'), classId: pid('cls_10_rpl1'), className: 'X RPL 1', subjectId: pid('sub_mat'), subjectName: 'Matematika Terapan Vokasi', teacherId: pid('emp_guru_1'), teacherName: 'Andi Wijaya, S.Kom., M.T.', dayOfWeek: 'Rabu', startTime: '08:00', endTime: '09:30', room: 'Lab RPL 1', academicYear: '2026/2027' },
      ],
      students: [
        {
          id: pid('stu_1'), nis: '2024301', nisn: '0083003001', fullName: 'Rafiandra Putra Pratama', gender: 'Laki-laki',
          birthPlace: 'Jakarta', birthDate: '2009-02-10', religion: 'Islam', address: 'Jl. Penggilingan Baru No. 17',
          phone: '081290030001', email: 'rafiandra.smk@siswa.sch.id', fatherName: 'Sudrajat Wibowo', motherName: 'Erna Suryani',
          guardianName: 'Sudrajat Wibowo', parentOccupation: 'Teknisi Industri', parentPhone: '081190030001', parentUid: uid, studentUid: uid,
          entryYear: '2024', classId: pid('cls_12_rpl1'), className: 'XII RPL 1', major: 'RPL (Rekayasa Perangkat Lunak)', status: 'Aktif',
          educationHistory: 'SMPN 195 Jakarta (Lulus 2024)',
        },
        {
          id: pid('stu_2'), nis: '2024302', nisn: '0083003002', fullName: 'Siti Nurhaliza Putri', gender: 'Perempuan',
          birthPlace: 'Bekasi', birthDate: '2009-06-24', religion: 'Islam', address: 'Jl. Pulo Gebang No. 8',
          phone: '081290030002', email: 'siti.smk@siswa.sch.id', fatherName: 'Maman Abdurrahman', motherName: 'Lilis Suryani',
          guardianName: 'Maman Abdurrahman', parentOccupation: 'Karyawan Swasta', parentPhone: '081190030002', parentUid: '', studentUid: '',
          entryYear: '2024', classId: pid('cls_12_akl1'), className: 'XII AKL 1', major: 'AKL (Akuntansi & Keuangan Lembaga)', status: 'Aktif',
          educationHistory: 'MTsN 21 Jakarta (Lulus 2024)',
        },
        {
          id: pid('stu_3'), nis: '2025311', nisn: '0093003003', fullName: 'Fadlan Akbar Maulana', gender: 'Laki-laki',
          birthPlace: 'Depok', birthDate: '2010-03-15', religion: 'Islam', address: 'Jl. Pondok Kelapa Selatan No. 20',
          phone: '081290030003', email: 'fadlan.smk@siswa.sch.id', fatherName: 'Irfan Maulana', motherName: 'Dian Pertiwi',
          guardianName: 'Irfan Maulana', parentOccupation: 'Network Engineer', parentPhone: '081190030003', parentUid: '', studentUid: '',
          entryYear: '2025', classId: pid('cls_11_tkj1'), className: 'XI TKJ 1', major: 'TKJ (Teknik Komputer & Jaringan)', status: 'Aktif',
          educationHistory: 'SMPN 252 Jakarta (Lulus 2025)',
        },
        {
          id: pid('stu_4'), nis: '2026305', nisn: '0103003004', fullName: 'Aulia Putri Kinanti', gender: 'Perempuan',
          birthPlace: 'Jakarta', birthDate: '2011-01-28', religion: 'Islam', address: 'Jl. Duren Sawit Raya No. 41',
          phone: '081290030004', email: 'aulia.smk@siswa.sch.id', fatherName: 'Slamet Santoso', motherName: 'Sri Hartati',
          guardianName: 'Slamet Santoso', parentOccupation: 'Wiraswasta', parentPhone: '081190030004', parentUid: '', studentUid: '',
          entryYear: '2026', classId: pid('cls_10_rpl1'), className: 'X RPL 1', major: 'RPL (Rekayasa Perangkat Lunak)', status: 'Aktif',
          educationHistory: 'SMPN 194 Jakarta (Lulus 2026)',
        },
        {
          id: pid('stu_5'), nis: '2024319', nisn: '0083003005', fullName: 'Bagus Setiawan', gender: 'Laki-laki',
          birthPlace: 'Tangerang', birthDate: '2009-11-11', religion: 'Kristen', address: 'Jl. Malaka Merah No. 12',
          phone: '081290030005', email: 'bagus.smk@siswa.sch.id', fatherName: 'Hendra Setiawan', motherName: 'Evi Susanti',
          guardianName: 'Hendra Setiawan', parentOccupation: 'Mekanik', parentPhone: '081190030005', parentUid: '', studentUid: '',
          entryYear: '2024', classId: pid('cls_12_rpl1'), className: 'XII RPL 1', major: 'RPL (Rekayasa Perangkat Lunak)', status: 'Tidak Aktif',
          educationHistory: 'SMPN 139 Jakarta (Penyesuaian PKL)',
        },
      ],
      prevAttendanceClass: { id: pid('cls_11_tkj1'), name: 'XI TKJ 1' },
      currentAttendanceClass: { id: pid('cls_12_rpl1'), name: 'XII RPL 1' },
      prevFinanceTitle: 'Biaya Uji Kompetensi Awal & Praktik Bengkel TA 2025/2026',
      prevFinanceIncomeTitle: 'Dana Pengembangan Bengkel Vokasi SMK Angkatan 2025',
      prevFinanceExpenseTitle: 'Pembaruan Perangkat Server & Lisensi Lab SMK TA 2025/2026',
      currentFinanceActivityTitle: 'Biaya Uji Sertifikasi Kompetensi (UKK LSP-P1) & PKL',
      currentFinanceIncomeTitle: 'Pelunasan Dana Praktik Industri SMK Angkatan 2026',
      currentFinanceExpenseTitle: 'Pengadaan Router Mikrotik & Workstation Lab RPL/TKJ',
      elearningItems: [
        {
          id: pid('el_1'), itemType: 'Materi', title: 'Modul REST API, Basis Data Relasional & TypeScript', subjectName: 'Pemrograman Web & Perangkat Lunak',
          classId: pid('cls_12_rpl1'), className: 'XII RPL 1', teacherName: 'Andi Wijaya, S.Kom., M.T.',
          description: 'Panduan lengkap merancang skema relasional SQL, endpoint RESTful API, dan validasi payload untuk uji kompetensi keahlian.',
          resourceType: 'PDF', resourceUrl: 'https://belajar.kemdikbud.go.id/modul-rpl-smk.pdf', dueDate: '', questions: [],
        },
        {
          id: pid('el_2'), itemType: 'Tugas', title: 'Laporan Praktik Kerja Lapangan (PKL) & Portofolio Aplikasi', subjectName: 'Pemrograman Web & Perangkat Lunak',
          classId: pid('cls_12_rpl1'), className: 'XII RPL 1', teacherName: 'Andi Wijaya, S.Kom., M.T.',
          description: 'Unggah laporan kemajuan PKL industri beserta tautan repositori proyek aplikasi yang dikerjakan di mitra DUDI.',
          resourceType: 'Dokumen', resourceUrl: '', dueDate: '2026-12-08', questions: [],
        },
        {
          id: pid('el_3'), itemType: 'Kuis', title: 'Simulasi UKK CBT: Basis Data SQL & Keamanan Web SMK', subjectName: 'Pemrograman Web & Perangkat Lunak',
          classId: pid('cls_12_rpl1'), className: 'XII RPL 1', teacherName: 'Andi Wijaya, S.Kom., M.T.',
          description: 'Latihan Uji Kompetensi Keahlian (UKK) bidang Rekayasa Perangkat Lunak dengan skor & pembahasan otomatis.',
          resourceType: 'CBT', resourceUrl: '', dueDate: '2026-12-10',
          questions: [
            'Perintah SQL untuk mengambil data unik tanpa duplikasi adalah...|SELECT UNIQUE|SELECT DISTINCT|SELECT GROUP|SELECT ONLY|1|DISTINCT digunakan setelah SELECT untuk menghilangkan baris duplikat.',
            'Kode status HTTP untuk permintaan berhasil membuat resource baru adalah...|200|201|301|404|1|HTTP 201 Created menandakan resource baru berhasil dibuat di server.',
            'Fungsi Foreign Key pada basis data relasional adalah...|Menghapus tabel otomatis|Menghubungkan integritas antar tabel|Mengompresi ukuran indeks|Menjalankan query paralel|1|Foreign Key menjamin integritas referensial antar tabel induk dan anak.',
          ],
        },
      ],
      grades: [
        {
          id: pid('grd_1'), studentId: pid('stu_1'), studentName: 'Rafiandra Putra Pratama', nis: '2024301',
          classId: pid('cls_12_rpl1'), className: 'XII RPL 1', subjectId: pid('sub_rpl'), subjectName: 'Pemrograman Web & Perangkat Lunak',
          tugas: 94, harian: 92, praktik: 96, proyek: 95, uts: 91, uas: 93,
          finalScore: 93.6, predicate: 'A', competencyDesc: 'Sangat kompeten membangun aplikasi full-stack, autentikasi, serta manajemen basis data siap industri.',
          attitude: 'Sangat Baik', extracurricularNote: 'Klub LKS Software (A)', homeroomNote: 'Direkomendasikan sebagai kandidat LKS Tingkat Provinsi.',
          validationStatus: 'Disetujui Kepala Sekolah', parentUid: uid, studentUid: uid,
        },
        {
          id: pid('grd_2'), studentId: pid('stu_1'), studentName: 'Rafiandra Putra Pratama', nis: '2024301',
          classId: pid('cls_12_rpl1'), className: 'XII RPL 1', subjectId: pid('sub_mat'), subjectName: 'Matematika Terapan Vokasi',
          tugas: 88, harian: 86, praktik: 89, proyek: 90, uts: 87, uas: 89,
          finalScore: 88.2, predicate: 'B', competencyDesc: 'Mampu menerapkan logika matriks, aljabar Boolean, dan statistika terapan.',
          attitude: 'Sangat Baik', extracurricularNote: 'Technopreneur SMK (A)', homeroomNote: 'Konsisten menyelesaikan tugas proyek tepat waktu.',
          validationStatus: 'Disetujui Wali Kelas', parentUid: uid, studentUid: uid,
        },
        {
          id: pid('grd_3'), studentId: pid('stu_2'), studentName: 'Siti Nurhaliza Putri', nis: '2024302',
          classId: pid('cls_12_akl1'), className: 'XII AKL 1', subjectId: pid('sub_akl'), subjectName: 'Akuntansi Keuangan & Perpajakan',
          tugas: 89, harian: 88, praktik: 90, proyek: 87, uts: 86, uas: 88,
          finalScore: 87.9, predicate: 'B', competencyDesc: 'Terampil menyusun jurnal penyesuaian, neraca lajur, dan pelaporan SPT masa PPN.',
          attitude: 'Sangat Baik', extracurricularNote: 'Koperasi Siswa (A)', homeroomNote: 'Teliti dalam penyusunan laporan keuangan praktikum.',
          validationStatus: 'Draft', parentUid: '', studentUid: '',
        },
      ],
      books: [
        { id: pid('book_1'), isbn: '978-602-244-401-1', title: 'Pemrograman Full-Stack Web & Basis Data SMK/MAK', category: 'Kejuruan TI', author: 'Andi Wijaya, M.T.', publisher: 'Andi Offset', year: 2025, stock: 35, availableStock: 30, shelfCode: 'SMK-RPL1' },
        { id: pid('book_2'), isbn: '978-602-424-402-5', title: 'Administrasi Sistem Jaringan & MikroTik RouterOS', category: 'Kejuruan Jaringan', author: 'Darma Putra, S.T.', publisher: 'Informatika', year: 2024, stock: 28, availableStock: 24, shelfCode: 'SMK-TKJ2' },
        { id: pid('book_3'), isbn: '978-602-038-403-8', title: 'Standar Akuntansi Keuangan Entitas & Pajak SMK', category: 'Bisnis & Akuntansi', author: 'Novianti Rahma, Ak.', publisher: 'Salemba Empat', year: 2024, stock: 24, availableStock: 21, shelfCode: 'SMK-AKL1' },
      ],
      inventory: [
        { id: pid('inv_1'), code: 'SMK-RPL-001', name: 'PC Workstation Studio RPL (Core i7 / 32GB)', category: 'Laboratorium Vokasi', quantity: 36, condition: 'Baik', location: 'Studio Software RPL', purchaseYear: 2025, assetValue: 468000000, maintenanceHistory: 'Upgrade SSD & Docker Environment Oktober 2026' },
        { id: pid('inv_2'), code: 'SMK-TKJ-008', name: 'Rack Server & RouterBoard MikroTik Lab TKJ', category: 'Perangkat Jaringan', quantity: 18, condition: 'Baik', location: 'Lab Jaringan TKJ', purchaseYear: 2025, assetValue: 162000000, maintenanceHistory: 'Kalibrasi kabel fiber optik & switch September 2026' },
        { id: pid('inv_3'), code: 'SMK-AKL-003', name: 'Terminal Simulasi Mini Bank & Mesin POS AKL', category: 'Peralatan Bisnis', quantity: 12, condition: 'Baik', location: 'Lab Akuntansi & Bank Mini', purchaseYear: 2024, assetValue: 78000000, maintenanceHistory: 'Audit perangkat cetak struk & software kasir Oktober 2026' },
      ],
      admissions: [
        {
          id: pid('ppdb_1'), registrationNo: 'PPDB-SMK-2026-0031', fullName: 'Dimas Aditya Putra', nisn: '0114455661',
          gender: 'Laki-laki', birthDate: '2011-04-09', originSchool: 'SMPN 199 Jakarta',
          parentName: 'Budianto Putra', parentPhone: '081377889900', parentEmail: 'budianto.p@gmail.com',
          desiredMajor: 'RPL (Rekayasa Perangkat Lunak)', documentStatus: 'Terverifikasi', adminScore: 94, academicScore: 92, status: 'Lulus Seleksi',
        },
        {
          id: pid('ppdb_2'), registrationNo: 'PPDB-SMK-2026-0032', fullName: 'Putri Rahmawati', nisn: '0114455662',
          gender: 'Perempuan', birthDate: '2011-09-17', originSchool: 'SMPN 255 Jakarta',
          parentName: 'Hendra Rahmat', parentPhone: '081277889911', parentEmail: 'hendra.rahmat@gmail.com',
          desiredMajor: 'AKL (Akuntansi & Keuangan Lembaga)', documentStatus: 'Lengkap', adminScore: 89, academicScore: 88, status: 'Lolos Administrasi',
        },
      ],
      extracurriculars: [
        { id: pid('eks_1'), name: 'Klub LKS Software & Network Engineering', coachName: 'Andi Wijaya, S.Kom., M.T.', scheduleDay: 'Rabu', scheduleTime: '15:30 - 17:30', location: 'Studio Software RPL', memberCount: 32, membersNote: 'Seleksi Tim LKS Tingkat Provinsi DKI', achievements: 'Medali Emas LKS IT Software Solutions Wilayah Jakarta Timur 2026' },
        { id: pid('eks_2'), name: 'Technopreneur & Bank Mini Siswa', coachName: 'Novianti Rahma, S.E., Ak.', scheduleDay: 'Kamis', scheduleTime: '15:00 - 16:30', location: 'Lab Akuntansi', memberCount: 28, membersNote: 'Pengelolaan Koperasi & Teaching Factory', achievements: 'Juara 1 Business Plan Vokasi Tingkat Kota 2026' },
        { id: pid('eks_3'), name: 'Paskibra & Bela Negara SMK', coachName: 'Darma Putra, S.T.', scheduleDay: 'Sabtu', scheduleTime: '08:00 - 10:30', location: 'Lapangan Upacara SMK', memberCount: 44, membersNote: 'Pasukan Pengibar Bendera & Disiplin Taruna', achievements: 'Juara 2 LKBB SMK Se-Jabodetabek 2026' },
      ],
      announcements: [
        {
          id: pid('ann_1'), type: 'Pengumuman', title: 'Pelaksanaan Uji Kompetensi Keahlian (UKK) & PAS Ganjil SMK 2026/2027',
          content: 'Penilaian Akhir Semester & Pra-Uji Kompetensi Keahlian LSP-P1 dimulai pada 7 Desember 2026 di masing-masing bengkel/lab kejuruan.',
          audience: 'Semua', eventDate: '2026-12-07', channel: 'Aplikasi', senderName: 'Wakil Kepala Kurikulum & Hubin SMK',
        },
        {
          id: pid('ann_2'), type: 'Kegiatan', title: 'Pembekalan PKL Gelombang II & Pembagian Rapor SMK',
          content: 'Mengundang orang tua/wali murid kelas X, XI, dan XII untuk pengambilan rapor serta penandatanganan persetujuan penempatan PKL industri.',
          audience: 'Orang Tua', eventDate: '2026-12-19', channel: 'WhatsApp', senderName: 'Koordinator BKK & PKL SMK',
        },
        {
          id: pid('ann_3'), type: 'Pesan', title: 'Undangan Pelatihan LKS Software Solutions & Review Portofolio',
          content: 'Kepada orang tua Ananda Rafiandra Putra Pratama, mohon dukungan untuk sesi pembinaan LKS tingkat provinsi setiap hari Rabu pukul 15.30 WIB.',
          audience: 'Orang Tua', eventDate: '2026-12-02', channel: 'Email', senderName: 'Andi Wijaya, S.Kom., M.T.',
        },
      ],
    };
  }

  // Default: SMA (preserves exact legacy SMA document IDs & records)
  return {
    classes: [
      { id: 'cls_10_a', name: 'X Merdeka 1', level: '10', major: 'Umum', homeroomTeacherId: 'emp_guru_1', homeroomTeacherName: 'Siti Aminah, S.Pd.', academicYear: '2026/2027', capacity: 36, room: 'Ruang 101' },
      { id: 'cls_11_ipa1', name: 'XI IPA 1', level: '11', major: 'MIPA', homeroomTeacherId: 'emp_guru_2', homeroomTeacherName: 'Budi Santoso, M.Pd.', academicYear: '2026/2027', capacity: 36, room: 'Ruang 201' },
      { id: 'cls_12_ipa1', name: 'XII IPA 1', level: '12', major: 'MIPA', homeroomTeacherId: 'emp_guru_3', homeroomTeacherName: 'Ratna Dewi, S.Si.', academicYear: '2026/2027', capacity: 34, room: 'Ruang 301' },
      { id: 'cls_12_ips1', name: 'XII IPS 1', level: '12', major: 'IPS', homeroomTeacherId: 'emp_guru_4', homeroomTeacherName: 'Agus Pratama, S.E.', academicYear: '2026/2027', capacity: 34, room: 'Ruang 302' },
    ],
    employees: [
      {
        id: 'emp_guru_1', nip: '198504122010012014', type: 'Guru', fullName: 'Siti Aminah, S.Pd.', position: 'Wali Kelas X Merdeka 1',
        subjects: 'Matematika Wajib', lastEducation: 'S1 Pendidikan Matematika UNJ', employmentStatus: 'PNS', phone: '081288112233',
        email: 'siti.aminah@sman-nusantara.sch.id', address: 'Jl. Kemang Timur No. 12', workHistory: '2010-sekarang: Guru Matematika',
        baseSalary: 5200000, allowance: 1200000, leaveDaysRemaining: 10, status: 'Aktif', employeeUid: '',
      },
      {
        id: 'emp_guru_2', nip: '198209182009021007', type: 'Guru', fullName: 'Budi Santoso, M.Pd.', position: 'Wali Kelas XI IPA 1',
        subjects: 'Fisika & Informatika', lastEducation: 'S2 Pendidikan Fisika UI', employmentStatus: 'PNS', phone: '081377445566',
        email: 'budi.santoso@sman-nusantara.sch.id', address: 'Jl. Cilandak KKO No. 45', workHistory: '2009-sekarang: Guru Fisika',
        baseSalary: 5600000, allowance: 1400000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
      },
      {
        id: 'emp_guru_3', nip: '198901252014032009', type: 'Guru', fullName: 'Ratna Dewi, S.Si.', position: 'Wali Kelas XII IPA 1',
        subjects: 'Kimia & Biologi', lastEducation: 'S1 Kimia ITB', employmentStatus: 'PPPK', phone: '081566778899',
        email: 'ratna.dewi@sman-nusantara.sch.id', address: 'Jl. Tebet Barat Dalam No. 9', workHistory: '2014-sekarang: Guru Kimia',
        baseSalary: 4800000, allowance: 1100000, leaveDaysRemaining: 11, status: 'Aktif', employeeUid: '',
      },
      {
        id: 'emp_tu_1', nip: '199106112018011003', type: 'Tenaga Kependidikan', fullName: 'Rizky Ramadhan, A.Md.', position: 'Staff Tata Usaha & Operator',
        subjects: 'Administrasi Sekolah', lastEducation: 'D3 Manajemen Informatika', employmentStatus: 'Tetap Yayasan', phone: '085611223344',
        email: 'rizky.tu@sman-nusantara.sch.id', address: 'Jl. Pasar Minggu No. 21', workHistory: '2018-sekarang: Staff Tata Usaha',
        baseSalary: 3800000, allowance: 750000, leaveDaysRemaining: 12, status: 'Aktif', employeeUid: '',
      },
    ],
    subjects: [
      { id: 'sub_mat', code: 'MAT-101', name: 'Matematika', category: 'Wajib', teacherId: 'emp_guru_1', teacherName: 'Siti Aminah, S.Pd.', weeklyHours: 4, kkm: 75 },
      { id: 'sub_fis', code: 'FIS-201', name: 'Fisika', category: 'Peminatan MIPA', teacherId: 'emp_guru_2', teacherName: 'Budi Santoso, M.Pd.', weeklyHours: 4, kkm: 75 },
      { id: 'sub_kim', code: 'KIM-301', name: 'Kimia', category: 'Peminatan MIPA', teacherId: 'emp_guru_3', teacherName: 'Ratna Dewi, S.Si.', weeklyHours: 3, kkm: 75 },
      { id: 'sub_ind', code: 'IND-102', name: 'Bahasa Indonesia', category: 'Wajib', teacherId: 'emp_guru_1', teacherName: 'Siti Aminah, S.Pd.', weeklyHours: 4, kkm: 78 },
    ],
    schedules: [
      { id: 'sch_1', classId: 'cls_12_ipa1', className: 'XII IPA 1', subjectId: 'sub_mat', subjectName: 'Matematika', teacherId: 'emp_guru_1', teacherName: 'Siti Aminah, S.Pd.', dayOfWeek: 'Senin', startTime: '07:30', endTime: '09:00', room: 'Ruang 301', academicYear: '2026/2027' },
      { id: 'sch_2', classId: 'cls_12_ipa1', className: 'XII IPA 1', subjectId: 'sub_fis', subjectName: 'Fisika', teacherId: 'emp_guru_2', teacherName: 'Budi Santoso, M.Pd.', dayOfWeek: 'Senin', startTime: '09:15', endTime: '10:45', room: 'Lab Fisika', academicYear: '2026/2027' },
      { id: 'sch_3', classId: 'cls_11_ipa1', className: 'XI IPA 1', subjectId: 'sub_kim', subjectName: 'Kimia', teacherId: 'emp_guru_3', teacherName: 'Ratna Dewi, S.Si.', dayOfWeek: 'Selasa', startTime: '07:30', endTime: '09:00', room: 'Lab Kimia', academicYear: '2026/2027' },
      { id: 'sch_4', classId: 'cls_10_a', className: 'X Merdeka 1', subjectId: 'sub_ind', subjectName: 'Bahasa Indonesia', teacherId: 'emp_guru_1', teacherName: 'Siti Aminah, S.Pd.', dayOfWeek: 'Rabu', startTime: '08:00', endTime: '09:30', room: 'Ruang 101', academicYear: '2026/2027' },
    ],
    students: [
      {
        id: 'stu_1', nis: '2024001', nisn: '0081234501', fullName: 'Alya Putri Maharani', gender: 'Perempuan',
        birthPlace: 'Jakarta', birthDate: '2009-03-14', religion: 'Islam', address: 'Jl. Melati No. 18, Kebayoran Baru',
        phone: '081211112201', email: 'alya.putri@siswa.sch.id', fatherName: 'Hendra Wijaya', motherName: 'Lestari Handayani',
        guardianName: 'Hendra Wijaya', parentOccupation: 'Arsitek', parentPhone: '081199887701', parentUid: uid, studentUid: uid,
        entryYear: '2024', classId: 'cls_12_ipa1', className: 'XII IPA 1', major: 'MIPA', status: 'Aktif',
        educationHistory: 'SMPN 19 Jakarta (Lulus 2024)',
      },
      {
        id: 'stu_2', nis: '2024002', nisn: '0081234502', fullName: 'Dimas Pratama Putra', gender: 'Laki-laki',
        birthPlace: 'Bandung', birthDate: '2009-07-22', religion: 'Islam', address: 'Jl. Wijaya Kusuma No. 7',
        phone: '081211112202', email: 'dimas.pratama@siswa.sch.id', fatherName: 'Slamet Riyadi', motherName: 'Dewi Anggraini',
        guardianName: 'Slamet Riyadi', parentOccupation: 'Wiraswasta', parentPhone: '081199887702', parentUid: '', studentUid: '',
        entryYear: '2024', classId: 'cls_12_ipa1', className: 'XII IPA 1', major: 'MIPA', status: 'Aktif',
        educationHistory: 'SMPN 115 Jakarta (Lulus 2024)',
      },
      {
        id: 'stu_3', nis: '2025014', nisn: '0094561203', fullName: 'Nadia Kusuma Wardani', gender: 'Perempuan',
        birthPlace: 'Surabaya', birthDate: '2010-01-09', religion: 'Kristen', address: 'Jl. Fatmawati No. 102',
        phone: '081211112203', email: 'nadia.kw@siswa.sch.id', fatherName: 'Yohanes Kusuma', motherName: 'Maria Margaretha',
        guardianName: 'Yohanes Kusuma', parentOccupation: 'Dosen', parentPhone: '081199887703', parentUid: '', studentUid: '',
        entryYear: '2025', classId: 'cls_11_ipa1', className: 'XI IPA 1', major: 'MIPA', status: 'Aktif',
        educationHistory: 'SMPK Penabur Jakarta (Lulus 2025)',
      },
      {
        id: 'stu_4', nis: '2026008', nisn: '0107894504', fullName: 'Bagas Aditya Nugroho', gender: 'Laki-laki',
        birthPlace: 'Yogyakarta', birthDate: '2011-05-19', religion: 'Islam', address: 'Jl. Antasari No. 34',
        phone: '081211112204', email: 'bagas.an@siswa.sch.id', fatherName: 'Wahyu Nugroho', motherName: 'Sri Mulyani',
        guardianName: 'Wahyu Nugroho', parentOccupation: 'ASN', parentPhone: '081199887704', parentUid: '', studentUid: '',
        entryYear: '2026', classId: 'cls_10_a', className: 'X Merdeka 1', major: 'Umum', status: 'Aktif',
        educationHistory: 'SMPN 41 Jakarta (Lulus 2026)',
      },
      {
        id: 'stu_5', nis: '2024019', nisn: '0085566778', fullName: 'Farhan Ramadhan', gender: 'Laki-laki',
        birthPlace: 'Bekasi', birthDate: '2009-10-03', religion: 'Islam', address: 'Jl. Radio Dalam No. 5',
        phone: '081211112205', email: 'farhan.r@siswa.sch.id', fatherName: 'Ahmad Fauzi', motherName: 'Nurul Hidayah',
        guardianName: 'Ahmad Fauzi', parentOccupation: 'Karyawan Swasta', parentPhone: '081199887705', parentUid: '', studentUid: '',
        entryYear: '2024', classId: 'cls_12_ips1', className: 'XII IPS 1', major: 'IPS', status: 'Tidak Aktif',
        educationHistory: 'SMPN 68 Jakarta (Mutasi Sementara)',
      },
    ],
    prevAttendanceClass: { id: 'cls_11_ipa1', name: 'XI IPA 1' },
    currentAttendanceClass: { id: 'cls_12_ipa1', name: 'XII IPA 1' },
    prevFinanceTitle: 'SPP Semester Ganjil TA 2025/2026',
    prevFinanceIncomeTitle: 'Dana Pengembangan Pendidikan Angkatan 2025',
    prevFinanceExpenseTitle: 'Pemeliharaan Sarana Kelas TA 2025/2026',
    currentFinanceActivityTitle: 'Biaya Try Out UTBK & Study Tour',
    currentFinanceIncomeTitle: 'Pelunasan Dana Pengembangan Pendidikan Angkatan 2026',
    currentFinanceExpenseTitle: 'Pengadaan Alat Lab Kimia & Listrik Bulanan',
    elearningItems: [
      {
        id: 'el_1', itemType: 'Materi', title: 'Modul Limit Fungsi Aljabar & Trigonometri', subjectName: 'Matematika',
        classId: 'cls_12_ipa1', className: 'XII IPA 1', teacherName: 'Siti Aminah, S.Pd.',
        description: 'Materi lengkap limit fungsi aljabar beserta contoh soal HOTS persiapan ujian akhir.',
        resourceType: 'PDF', resourceUrl: 'https://belajar.kemdikbud.go.id/modul-limit.pdf', dueDate: '', questions: [],
      },
      {
        id: 'el_2', itemType: 'Tugas', title: 'Laporan Praktikum Hukum Ohm & Rangkaian Seri Paralel', subjectName: 'Fisika',
        classId: 'cls_12_ipa1', className: 'XII IPA 1', teacherName: 'Budi Santoso, M.Pd.',
        description: 'Susun laporan hasil percobaan laboratorium lengkap dengan grafik tegangan terhadap arus.',
        resourceType: 'Dokumen', resourceUrl: '', dueDate: '2026-12-08', questions: [],
      },
      {
        id: 'el_3', itemType: 'Kuis', title: 'Kuis Online: Turunan Fungsi & Aplikasi Gradien', subjectName: 'Matematika',
        classId: 'cls_12_ipa1', className: 'XII IPA 1', teacherName: 'Siti Aminah, S.Pd.',
        description: 'Kuis objektif pilihan ganda dengan penilaian otomatis dan pembahasan lengkap.',
        resourceType: 'CBT', resourceUrl: '', dueDate: '2026-12-10',
        questions: [
          'Turunan pertama dari f(x) = 3x^2 + 4x - 5 adalah...|6x + 4|3x + 4|6x - 5|3x^2 + 4|0|Gunakan aturan pangkat: d/dx(3x^2)=6x dan d/dx(4x)=4.',
          'Gradien garis singgung kurva y = x^2 di titik x = 3 adalah...|3|6|9|12|1|Gradien m = y\'(3) = 2(3) = 6.',
          'Jika f(x) = 5x - 7, maka nilai f\'(2) adalah...|3|5|7|10|1|Turunan fungsi linear ax + b adalah konstanta a = 5.',
        ],
      },
    ],
    grades: [
      {
        id: 'grd_1', studentId: 'stu_1', studentName: 'Alya Putri Maharani', nis: '2024001',
        classId: 'cls_12_ipa1', className: 'XII IPA 1', subjectId: 'sub_mat', subjectName: 'Matematika',
        tugas: 92, harian: 90, praktik: 88, proyek: 94, uts: 91, uas: 93,
        finalScore: 91.5, predicate: 'A', competencyDesc: 'Sangat baik dalam memahami konsep limit, turunan, dan pemecahan masalah.',
        attitude: 'Sangat Baik', extracurricularNote: 'KIR Sains (A)', homeroomNote: 'Pertahankan prestasi akademik yang sangat baik.',
        validationStatus: 'Disetujui Kepala Sekolah', parentUid: uid, studentUid: uid,
      },
      {
        id: 'grd_2', studentId: 'stu_1', studentName: 'Alya Putri Maharani', nis: '2024001',
        classId: 'cls_12_ipa1', className: 'XII IPA 1', subjectId: 'sub_fis', subjectName: 'Fisika',
        tugas: 88, harian: 87, praktik: 92, proyek: 90, uts: 86, uas: 89,
        finalScore: 88.5, predicate: 'B', competencyDesc: 'Baik dalam menganalisis rangkaian listrik dinamis dan induksi elektromagnetik.',
        attitude: 'Sangat Baik', extracurricularNote: 'KIR Sains (A)', homeroomNote: 'Aktif dalam praktikum laboratorium.',
        validationStatus: 'Disetujui Wali Kelas', parentUid: uid, studentUid: uid,
      },
      {
        id: 'grd_3', studentId: 'stu_2', studentName: 'Dimas Pratama Putra', nis: '2024002',
        classId: 'cls_12_ipa1', className: 'XII IPA 1', subjectId: 'sub_mat', subjectName: 'Matematika',
        tugas: 84, harian: 82, praktik: 80, proyek: 85, uts: 81, uas: 83,
        finalScore: 82.4, predicate: 'B', competencyDesc: 'Mampu menyelesaikan soal kalkulus dasar dengan tepat.',
        attitude: 'Baik', extracurricularNote: 'Basket (B)', homeroomNote: 'Tingkatkan ketelitian saat ujian.',
        validationStatus: 'Draft', parentUid: '', studentUid: '',
      },
    ],
    books: [
      { id: 'book_1', isbn: '978-602-244-112-1', title: 'Matematika Tingkat Lanjut SMA/MA Kelas XII', category: 'Pelajaran', author: 'Prof. Sukino', publisher: 'Erlangga', year: 2025, stock: 40, availableStock: 36, shelfCode: 'RAK-A1' },
      { id: 'book_2', isbn: '978-602-424-889-5', title: 'Laskar Pelangi (Edisi Literasi Sekolah)', category: 'Fiksi Sastra', author: 'Andrea Hirata', publisher: 'Bentang Pustaka', year: 2022, stock: 15, availableStock: 13, shelfCode: 'RAK-B3' },
      { id: 'book_3', isbn: '978-602-038-451-0', title: 'Algoritma & Pemrograman Dasar Python', category: 'Teknologi', author: 'Rinaldi Munir', publisher: 'Informatika', year: 2024, stock: 20, availableStock: 18, shelfCode: 'RAK-C2' },
    ],
    inventory: [
      { id: 'inv_1', code: 'AST-LAB-001', name: 'Komputer All-in-One Lab Informatika', category: 'Elektronik & IT', quantity: 32, condition: 'Baik', location: 'Lab Komputer 1', purchaseYear: 2025, assetValue: 288000000, maintenanceHistory: 'Servis berkala & update OS Oktober 2026' },
      { id: 'inv_2', code: 'AST-KLS-014', name: 'Proyektor Epson EB-X51', category: 'Media Pembelajaran', quantity: 18, condition: 'Baik', location: 'Seluruh Ruang Kelas', purchaseYear: 2024, assetValue: 117000000, maintenanceHistory: 'Pembersihan filter debu September 2026' },
      { id: 'inv_3', code: 'AST-LAB-009', name: 'Mikroskop Binokuler Olympus', category: 'Alat Laboratorium', quantity: 12, condition: 'Rusak Ringan', location: 'Lab Biologi', purchaseYear: 2022, assetValue: 54000000, maintenanceHistory: '2 unit butuh kalibrasi lensa okuler' },
    ],
    admissions: [
      {
        id: 'ppdb_1', registrationNo: 'PPDB-2026-0041', fullName: 'Keisya Azzahra', nisn: '0112233445',
        gender: 'Perempuan', birthDate: '2011-08-11', originSchool: 'SMPN 21 Jakarta',
        parentName: 'Dian Permana', parentPhone: '081344556677', parentEmail: 'dian.permana@gmail.com',
        desiredMajor: 'MIPA', documentStatus: 'Terverifikasi', adminScore: 92, academicScore: 89, status: 'Lulus Seleksi',
      },
      {
        id: 'ppdb_2', registrationNo: 'PPDB-2026-0042', fullName: 'Raka Pratama Wijaya', nisn: '0112233446',
        gender: 'Laki-laki', birthDate: '2011-04-02', originSchool: 'SMP Al-Azhar 4',
        parentName: 'Bambang Wijaya', parentPhone: '081233445566', parentEmail: 'bambang.w@gmail.com',
        desiredMajor: 'IPS', documentStatus: 'Lengkap', adminScore: 85, academicScore: 84, status: 'Lolos Administrasi',
      },
    ],
    extracurriculars: [
      { id: 'eks_1', name: 'Karya Ilmiah Remaja (KIR Sains)', coachName: 'Ratna Dewi, S.Si.', scheduleDay: 'Rabu', scheduleTime: '15:30 - 17:00', location: 'Lab Kimia', memberCount: 28, membersNote: 'Alya Putri Maharani (Ketua), Nadia Kusuma (Sekretaris)', achievements: 'Medali Perak OSN Kimia Tingkat Provinsi 2026' },
      { id: 'eks_2', name: 'Pramuka & Kepemimpinan', coachName: 'Budi Santoso, M.Pd.', scheduleDay: 'Jumat', scheduleTime: '14:00 - 16:30', location: 'Lapangan Utama', memberCount: 64, membersNote: 'Wajib Kelas X & Tim Inti Penegak', achievements: 'Juara Umum Lomba Tangkas Penggalang DKI 2026' },
      { id: 'eks_3', name: 'Robotika & Pemrograman', coachName: 'Rizky Ramadhan, A.Md.', scheduleDay: 'Sabtu', scheduleTime: '09:00 - 11:30', location: 'Lab Komputer 1', memberCount: 22, membersNote: 'Tim IoT & Line Follower', achievements: 'Finalis Kompetisi Robotik Nasional 2026' },
    ],
    announcements: [
      {
        id: 'ann_1', type: 'Pengumuman', title: 'Pelaksanaan Penilaian Akhir Semester (PAS) Ganjil 2026/2027',
        content: 'Penilaian Akhir Semester Ganjil akan dilaksanakan mulai 7 Desember 2026. Seluruh siswa wajib melunasi administrasi dan membawa kartu ujian.',
        audience: 'Semua', eventDate: '2026-12-07', channel: 'Aplikasi', senderName: 'Wakil Kepala Bidang Kurikulum',
      },
      {
        id: 'ann_2', type: 'Kegiatan', title: 'Rapat Pleno Komite & Pembagian Rapor Semester Ganjil',
        content: 'Mengundang seluruh orang tua/wali murid kelas X, XI, dan XII untuk menghadiri pengambilan rapor serta konsultasi akademik bersama wali kelas.',
        audience: 'Orang Tua', eventDate: '2026-12-19', channel: 'WhatsApp', senderName: 'Kepala Sekolah',
      },
      {
        id: 'ann_3', type: 'Pesan', title: 'Catatan Wali Kelas: Persiapan Lomba OSN & Try Out',
        content: 'Kepada orang tua Ananda Alya Putri Maharani, mohon dukungan untuk jadwal pembinaan intensif setiap hari Rabu pukul 15.30 WIB.',
        audience: 'Orang Tua', eventDate: '2026-12-02', channel: 'Email', senderName: 'Ratna Dewi, S.Si. (Wali Kelas XII IPA 1)',
      },
    ],
  };
}

export async function seedInitialSchoolData(targetLevel?: SchoolLevel): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Harus login untuk inisialisasi data.');
  const uid = user.uid;
  const level = targetLevel || getActiveSchoolLevel();
  const unit = getSchoolUnitConfig(level);
  const p = unit.docPrefix;
  const pid = (rawId: string) => `${p}${rawId}`;
  const schoolId = unit.schoolId;

  const bundle = buildUnitSeedBundle(unit, uid);
  const batch = writeBatch(db);

  // 1. School Settings (isolated doc per jenjang)
  batch.set(doc(db, 'school_settings', unit.settingsDocId), {
    schoolName: unit.defaultSchoolName,
    npsn: unit.defaultNpsn,
    level: unit.level,
    address: unit.defaultAddress,
    phone: unit.defaultPhone,
    email: unit.defaultEmail,
    principalName: unit.defaultPrincipalName,
    activeAcademicYear: '2026/2027',
    activeSemester: 'Ganjil',
    schoolHours: unit.defaultHours,
    monthlyTuitionFee: unit.defaultMonthlyTuitionFee,
    documentNumberFormat: 'NO/{JENIS}/{TAHUN}/{URUT}',
    letterheadText: unit.defaultLetterhead,
    reportTemplate: unit.defaultReportTemplate,
    integrations: unit.defaultFacilitiesNote,
    themePreset: unit.defaultTheme,
    passwordMinLength: 8,
    passwordRequireUppercase: true,
    passwordRequireNumber: true,
    passwordRequireSpecialChar: true,
    passwordExpirationDays: 90,
    bookLowStockThreshold: 5,
    inventoryLowStockThreshold: 5,
    logoUrl: unit.defaultLogoPath,
    loginBackgroundUrl: unit.defaultLoginBgPath,
    schoolId,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  // 2. Role Permissions (10 roles scoped to this jenjang)
  ALL_ROLES.forEach((r) => {
    const mods = DEFAULT_ROLE_MODULES[r];
    const writeMods = r === 'siswa' || r === 'orang_tua' ? ['elearning', 'communication'] : mods;
    batch.set(doc(db, 'role_permissions', getRolePermissionDocId(level, r)), {
      roleId: r,
      roleName: ROLE_LABELS[r],
      description: `Hak akses standar ${unit.shortLabel} untuk peran ${ROLE_LABELS[r]}`,
      allowedModules: mods,
      canWriteModules: writeMods,
      schoolId,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  });

  // 3. Academic Years (Current & Previous)
  batch.set(doc(db, 'academic_years', pid('ay_2025_genap')), {
    name: '2025/2026',
    semester: 'Genap',
    isActive: false,
    startDate: '2025-07-14',
    endDate: '2026-06-20',
    holidays: ['2025-08-17 Hari Kemerdekaan RI', '2026-03-20 Hari Raya Nyepi'],
    schoolId,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'academic_years', pid('ay_2026_ganjil')), {
    name: '2026/2027',
    semester: 'Ganjil',
    isActive: true,
    startDate: '2026-07-13',
    endDate: '2026-12-19',
    holidays: ['2026-08-17 Hari Kemerdekaan RI', '2026-09-25 Maulid Nabi Muhammad SAW', '2026-12-25 Hari Natal'],
    schoolId,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  // 4. Classes
  bundle.classes.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'classes', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 5. Employees
  bundle.employees.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'employees', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 6. Subjects
  bundle.subjects.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'subjects', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 7. Schedules
  bundle.schedules.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'schedules', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 8. Students
  bundle.students.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'students', id), {
      ...rest,
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // 9. Attendance (Current + Previous Academic Year)
  const today = new Date().toISOString().slice(0, 10);
  const s1 = bundle.students[0];
  const s2 = bundle.students[1];
  const s3 = bundle.students[2];
  const s4 = bundle.students[3];
  const s5 = bundle.students[4];
  const g1 = bundle.employees[0];
  const sub1 = bundle.subjects[0];

  const attendanceRows = [
    { id: pid('att_1'), targetType: 'Siswa', targetId: s1.id, targetName: s1.fullName, classId: s1.classId, className: s1.className, subjectName: 'Harian', date: today, status: 'Hadir', notes: 'Tepat waktu', permitLetterName: '', method: 'QR Code', parentUid: uid, studentUid: uid },
    { id: pid('att_2'), targetType: 'Siswa', targetId: s2.id, targetName: s2.fullName, classId: s2.classId, className: s2.className, subjectName: 'Harian', date: today, status: 'Hadir', notes: '', permitLetterName: '', method: 'RFID', parentUid: '', studentUid: '' },
    { id: pid('att_3'), targetType: 'Siswa', targetId: s3.id, targetName: s3.fullName, classId: s3.classId, className: s3.className, subjectName: 'Harian', date: today, status: 'Izin', notes: 'Mengikuti lomba tingkat kota', permitLetterName: 'Surat_Dispensasi_Lomba.pdf', method: 'Manual', parentUid: '', studentUid: '' },
    { id: pid('att_4'), targetType: 'Siswa', targetId: s4.id, targetName: s4.fullName, classId: s4.classId, className: s4.className, subjectName: 'Harian', date: today, status: 'Terlambat', notes: 'Terlambat 10 menit', permitLetterName: '', method: 'QR Code', parentUid: '', studentUid: '' },
    { id: pid('att_5'), targetType: 'Guru', targetId: g1.id, targetName: g1.fullName, classId: '', className: 'Staff Pengajar', subjectName: sub1.name, date: today, status: 'Hadir', notes: 'Hadir 06:45 WIB', permitLetterName: '', method: 'RFID', parentUid: '', studentUid: '' },
    { id: pid('att_prev_1'), targetType: 'Siswa', targetId: s1.id, targetName: s1.fullName, classId: bundle.prevAttendanceClass.id, className: bundle.prevAttendanceClass.name, subjectName: 'Harian', date: '2025-11-12', status: 'Hadir', notes: 'TA 2025/2026', permitLetterName: '', method: 'QR Code', parentUid: uid, studentUid: uid },
    { id: pid('att_prev_2'), targetType: 'Siswa', targetId: s2.id, targetName: s2.fullName, classId: bundle.prevAttendanceClass.id, className: bundle.prevAttendanceClass.name, subjectName: 'Harian', date: '2025-11-12', status: 'Sakit', notes: 'Demam ringan', permitLetterName: '', method: 'Manual', parentUid: '', studentUid: '' },
    { id: pid('att_prev_3'), targetType: 'Siswa', targetId: s3.id, targetName: s3.fullName, classId: bundle.classes[0].id, className: bundle.classes[0].name, subjectName: 'Harian', date: '2026-02-18', status: 'Hadir', notes: 'TA 2025/2026', permitLetterName: '', method: 'RFID', parentUid: '', studentUid: '' },
    { id: pid('att_prev_4'), targetType: 'Siswa', targetId: s5.id, targetName: s5.fullName, classId: bundle.prevAttendanceClass.id, className: bundle.prevAttendanceClass.name, subjectName: 'Harian', date: '2026-02-18', status: 'Hadir', notes: 'TA 2025/2026', permitLetterName: '', method: 'QR Code', parentUid: '', studentUid: '' },
  ];
  attendanceRows.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'attendance', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 10. E-Learning
  bundle.elearningItems.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'elearning_items', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 11. Grades
  bundle.grades.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'grades', id), {
      ...rest,
      semester: 'Ganjil',
      academicYear: '2026/2027',
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  });

  // 12. Finance Records
  const sppFee = unit.defaultMonthlyTuitionFee;
  const prevSppFee = Math.max(250000, sppFee - 50000);
  const activityFee = Math.round(sppFee * 1.2);
  const incomeCurrent = Math.round(sppFee * 25);
  const incomePrev = Math.round(prevSppFee * 22);
  const expenseCurrent = Math.round(sppFee * 9);
  const expensePrev = Math.round(prevSppFee * 8);

  const financeRows = [
    {
      id: pid('fin_1'), recordType: 'Tagihan', category: 'SPP', title: `SPP Bulan November 2026 (${unit.shortLabel})`,
      studentId: s1.id, studentName: s1.fullName, className: s1.className,
      amount: sppFee, paidAmount: sppFee, status: 'Lunas', dueDate: '2026-11-10', paymentDate: '2026-11-05',
      paymentMethod: 'Virtual Account BNI', receiptNo: `KW/${unit.shortLabel}/2026/11/001`, parentUid: uid, studentUid: uid,
    },
    {
      id: pid('fin_2'), recordType: 'Tagihan', category: 'Uang Kegiatan', title: bundle.currentFinanceActivityTitle,
      studentId: s1.id, studentName: s1.fullName, className: s1.className,
      amount: activityFee, paidAmount: Math.round(activityFee / 2), status: 'Cicilan', dueDate: '2026-12-15', paymentDate: '2026-11-20',
      paymentMethod: 'Transfer Bank', receiptNo: `KW/${unit.shortLabel}/2026/11/018`, parentUid: uid, studentUid: uid,
    },
    {
      id: pid('fin_3'), recordType: 'Tagihan', category: 'SPP', title: `SPP Bulan November 2026 (${unit.shortLabel})`,
      studentId: s2.id, studentName: s2.fullName, className: s2.className,
      amount: sppFee, paidAmount: 0, status: 'Belum Lunas', dueDate: '2026-11-10', paymentDate: '',
      paymentMethod: '', receiptNo: '', parentUid: '', studentUid: '',
    },
    {
      id: pid('fin_4'), recordType: 'Pemasukan', category: 'Uang Gedung', title: bundle.currentFinanceIncomeTitle,
      studentId: '', studentName: `Kolektif ${bundle.classes[0].name}`, className: bundle.classes[0].name,
      amount: incomeCurrent, paidAmount: incomeCurrent, status: 'Tercatat', dueDate: '2026-11-01', paymentDate: '2026-11-12',
      paymentMethod: 'Transfer Bank', receiptNo: `KAS-IN/${unit.shortLabel}/2026/11/04`, parentUid: '', studentUid: '',
    },
    {
      id: pid('fin_5'), recordType: 'Pengeluaran', category: 'Operasional', title: bundle.currentFinanceExpenseTitle,
      studentId: '', studentName: 'Vendor Sarana Pendidikan', className: 'Umum',
      amount: expenseCurrent, paidAmount: expenseCurrent, status: 'Tercatat', dueDate: '2026-11-18', paymentDate: '2026-11-18',
      paymentMethod: 'Transfer Bank', receiptNo: `KAS-OUT/${unit.shortLabel}/2026/11/09`, parentUid: '', studentUid: '',
    },
    {
      id: pid('fin_prev_1'), recordType: 'Tagihan', category: 'SPP', title: bundle.prevFinanceTitle,
      studentId: s1.id, studentName: s1.fullName, className: bundle.prevAttendanceClass.name,
      amount: prevSppFee, paidAmount: prevSppFee, status: 'Lunas', dueDate: '2025-11-10', paymentDate: '2025-11-06',
      paymentMethod: 'Virtual Account BNI', receiptNo: `KW/${unit.shortLabel}/2025/11/001`, parentUid: uid, studentUid: uid,
    },
    {
      id: pid('fin_prev_2'), recordType: 'Pemasukan', category: 'Uang Gedung', title: bundle.prevFinanceIncomeTitle,
      studentId: '', studentName: `Kolektif ${bundle.classes[0].name}`, className: bundle.classes[0].name,
      amount: incomePrev, paidAmount: incomePrev, status: 'Tercatat', dueDate: '2025-09-10', paymentDate: '2025-09-15',
      paymentMethod: 'Transfer Bank', receiptNo: `KAS-IN/${unit.shortLabel}/2025/09/02`, parentUid: '', studentUid: '',
    },
    {
      id: pid('fin_prev_3'), recordType: 'Pengeluaran', category: 'Operasional', title: bundle.prevFinanceExpenseTitle,
      studentId: '', studentName: 'CV Karya Mandiri', className: 'Umum',
      amount: expensePrev, paidAmount: expensePrev, status: 'Tercatat', dueDate: '2026-02-12', paymentDate: '2026-02-12',
      paymentMethod: 'Transfer Bank', receiptNo: `KAS-OUT/${unit.shortLabel}/2026/02/05`, parentUid: '', studentUid: '',
    },
  ];
  financeRows.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'finance_records', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 13. Books & Loans
  bundle.books.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'books', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  const firstBook = bundle.books[0];
  batch.set(doc(db, 'book_loans', pid('loan_1')), {
    bookId: firstBook.id, bookTitle: firstBook.title,
    memberId: s1.id, memberName: s1.fullName, memberClass: s1.className,
    loanDate: '2026-11-22', dueDate: '2026-11-29', returnDate: '', fineAmount: 0, status: 'Dipinjam',
    schoolId, createdBy: uid, createdAt: serverTimestamp(),
  });

  // 14. Inventory
  bundle.inventory.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'inventory', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 15. Admissions (PPDB)
  bundle.admissions.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'admissions', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 16. Extracurriculars
  bundle.extracurriculars.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'extracurriculars', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 17. Announcements & Calendar
  bundle.announcements.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'announcements', id), { ...rest, schoolId, createdBy: uid, createdAt: serverTimestamp() });
  });

  // 18. Payroll & Leaves
  const tuEmp = bundle.employees[3] || bundle.employees[0];
  batch.set(doc(db, 'payroll_leaves', pid('pay_1')), {
    docType: 'Gaji', employeeId: g1.id, employeeName: g1.fullName, position: g1.position,
    period: 'November 2026', baseSalary: g1.baseSalary, allowance: g1.allowance, deduction: 250000, netSalary: g1.baseSalary + g1.allowance - 250000,
    leaveStart: '', leaveEnd: '', leaveReason: '', status: 'Dibayarkan',
    schoolId, createdBy: uid, createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'payroll_leaves', pid('cuti_1')), {
    docType: 'Cuti', employeeId: tuEmp.id, employeeName: tuEmp.fullName, position: tuEmp.position,
    period: 'Desember 2026', baseSalary: 0, allowance: 0, deduction: 0, netSalary: 0,
    leaveStart: '2026-12-21', leaveEnd: '2026-12-23', leaveReason: 'Acara keluarga di luar kota', status: 'Menunggu',
    schoolId, createdBy: uid, createdAt: serverTimestamp(),
  });

  // 19. Help Center / FAQ scoped to jenjang
  DEFAULT_HELP_FAQ_SEEDS.forEach((faq) => {
    batch.set(doc(db, 'help_faqs', pid(faq.id)), {
      title: faq.title.slice(0, 160),
      answer: faq.answer.slice(0, 1500),
      category: faq.category,
      targetRole: faq.targetRole,
      steps: faq.steps.slice(0, 10),
      relatedModule: faq.relatedModule.slice(0, 40),
      sortOrder: faq.sortOrder,
      helpfulCount: 0,
      isPublished: true,
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // 20. Alumni Records, Cohort Discussion Groups, Posts & Reunion Polls
  appendAlumniSeedToBatch(batch, unit, uid);

  await batch.commit();
}

function appendAlumniSeedToBatch(
  batch: ReturnType<typeof writeBatch>,
  unit: ReturnType<typeof getSchoolUnitConfig>,
  uid: string
) {
  const p = unit.docPrefix;
  const pid = (rawId: string) => `${p}${rawId}`;
  const schoolId = unit.schoolId;
  const schoolShort = unit.level === 'SMA' ? 'SMA Panca Moral - Cikampek' : unit.defaultSchoolName;

  const alumniList =
    unit.level === 'SD'
      ? [
          {
            id: pid('alm_1'), studentId: '', nisn: '0115500101', fullName: 'M. Farhan Pratama', gender: 'Laki-laki',
            graduationYear: '2024', major: 'Fase C', className: 'VI A', currentActivity: 'Kuliah',
            universityOrCompany: 'SMP Negeri 1 Cikampek', jobTitleOrFaculty: 'Peserta Didik Kelas VII Unggulan',
            city: 'Karawang', phone: '0812-1001-3344', email: 'farhan.alumni@sdn.sch.id', linkedinOrSocial: '@farhan_p',
          },
          {
            id: pid('alm_2'), studentId: '', nisn: '0115500102', fullName: 'Nadia Azzahra', gender: 'Perempuan',
            graduationYear: '2025', major: 'Fase C', className: 'VI B', currentActivity: 'Kuliah',
            universityOrCompany: 'MTs Negeri Cikampek', jobTitleOrFaculty: 'Kelas Tahfidz & Sains',
            city: 'Karawang', phone: '0813-2201-7788', email: 'nadia.azzahra@sdn.sch.id', linkedinOrSocial: '@nadia.az',
          },
        ]
      : unit.level === 'SMP'
      ? [
          {
            id: pid('alm_1'), studentId: '', nisn: '0098800201', fullName: 'Rafi Akbar Wijaya', gender: 'Laki-laki',
            graduationYear: '2024', major: 'Olimpiade Sains', className: 'IX A', currentActivity: 'Kuliah',
            universityOrCompany: 'SMA Panca Moral - Cikampek', jobTitleOrFaculty: 'Kelas XI MIPA 1',
            city: 'Karawang', phone: '0812-8811-2200', email: 'rafi.akbar@smp.sch.id', linkedinOrSocial: '@rafi.akbar',
          },
          {
            id: pid('alm_2'), studentId: '', nisn: '0098800202', fullName: 'Aulia Putri Kinanti', gender: 'Perempuan',
            graduationYear: '2025', major: 'Bilingual', className: 'IX B', currentActivity: 'Kuliah',
            universityOrCompany: 'SMAN 1 Cikampek', jobTitleOrFaculty: 'Kelas X Merdeka',
            city: 'Karawang', phone: '0856-9911-4411', email: 'aulia.kinanti@smp.sch.id', linkedinOrSocial: '@auliakinanti',
          },
        ]
      : unit.level === 'SMK'
      ? [
          {
            id: pid('alm_1'), studentId: '', nisn: '0061100301', fullName: 'Gilang Ramadhan', gender: 'Laki-laki',
            graduationYear: '2024', major: 'RPL (Rekayasa Perangkat Lunak)', className: 'XII RPL 1', currentActivity: 'Bekerja',
            universityOrCompany: 'PT Astra Honda Motor (Kawasan Industri Karawang)', jobTitleOrFaculty: 'Junior Software Developer',
            city: 'Karawang', phone: '0812-7722-9901', email: 'gilang.rpl@smk.sch.id', linkedinOrSocial: 'linkedin.com/in/gilang-rpl',
          },
          {
            id: pid('alm_2'), studentId: '', nisn: '0061100302', fullName: 'Siti Nurhaliza', gender: 'Perempuan',
            graduationYear: '2025', major: 'AKL (Akuntansi & Keuangan Lembaga)', className: 'XII AKL 1', currentActivity: 'Studi & Kerja',
            universityOrCompany: 'Universitas Singaperbangsa Karawang & Bank BRI Cikampek', jobTitleOrFaculty: 'S1 Akuntansi / Teller Intern',
            city: 'Karawang', phone: '0857-6611-8802', email: 'siti.akl@smk.sch.id', linkedinOrSocial: '@siti.nurhaliza',
          },
          {
            id: pid('alm_3'), studentId: '', nisn: '0051100303', fullName: 'Bagas Prakoso', gender: 'Laki-laki',
            graduationYear: '2023', major: 'TKJ (Teknik Komputer & Jaringan)', className: 'XII TKJ 1', currentActivity: 'Wirausaha',
            universityOrCompany: 'Cikampek Net & IT Solutions', jobTitleOrFaculty: 'Founder / Network Engineer',
            city: 'Karawang', phone: '0813-4455-7703', email: 'bagas.tkj@smk.sch.id', linkedinOrSocial: '@bagasnet.ckp',
          },
        ]
      : [
          {
            id: pid('alm_1'), studentId: '', nisn: '0063401001', fullName: 'Fajar Nugroho, S.T.', gender: 'Laki-laki',
            graduationYear: '2022', major: 'MIPA', className: 'XII IPA 1', currentActivity: 'Bekerja',
            universityOrCompany: 'PT Pupuk Kujang Cikampek', jobTitleOrFaculty: 'Process Engineer (Alumni Teknik Kimia ITB)',
            city: 'Karawang', phone: '0812-9045-2211', email: 'fajar.nugroho@alumni-pamor.sch.id', linkedinOrSocial: 'linkedin.com/in/fajarnugroho',
          },
          {
            id: pid('alm_2'), studentId: '', nisn: '0073401002', fullName: 'Rina Kusumawati', gender: 'Perempuan',
            graduationYear: '2024', major: 'MIPA', className: 'XII IPA 1', currentActivity: 'Kuliah',
            universityOrCompany: 'Institut Pertanian Bogor (IPB University)', jobTitleOrFaculty: 'S1 Ilmu Gizi (Semester 5)',
            city: 'Bogor', phone: '0813-8821-4433', email: 'rina.kusuma@alumni-pamor.sch.id', linkedinOrSocial: '@rinakusuma.pamor',
          },
          {
            id: pid('alm_3'), studentId: '', nisn: '0073401003', fullName: 'Dimas Aditya Putra', gender: 'Laki-laki',
            graduationYear: '2024', major: 'IPS', className: 'XII IPS 1', currentActivity: 'Studi & Kerja',
            universityOrCompany: 'Universitas Padjadjaran & Startup EduTech Bandung', jobTitleOrFaculty: 'S1 Manajemen · Business Development',
            city: 'Bandung', phone: '0856-7712-9012', email: 'dimas.aditya@alumni-pamor.sch.id', linkedinOrSocial: 'linkedin.com/in/dimasaditya',
          },
          {
            id: pid('alm_4'), studentId: '', nisn: '0083401004', fullName: 'Nabila Putri Ramadhani', gender: 'Perempuan',
            graduationYear: '2025', major: 'MIPA', className: 'XII IPA 2', currentActivity: 'Kuliah',
            universityOrCompany: 'Universitas Singaperbangsa Karawang (UNSIKA)', jobTitleOrFaculty: 'S1 Teknik Informatika',
            city: 'Karawang', phone: '0821-4490-1122', email: 'nabila.putri@alumni-pamor.sch.id', linkedinOrSocial: '@nabilaptr',
          },
          {
            id: pid('alm_5'), studentId: '', nisn: '0063401005', fullName: 'Hendra Wijaya', gender: 'Laki-laki',
            graduationYear: '2023', major: 'IPS', className: 'XII IPS 1', currentActivity: 'Wirausaha',
            universityOrCompany: 'Kopi Sawah & Roastery Cikampek', jobTitleOrFaculty: 'Owner & Alumni SMA Panca Moral - Cikampek',
            city: 'Karawang', phone: '0819-3312-6677', email: 'hendra.wijaya@alumni-pamor.sch.id', linkedinOrSocial: '@hendraroastery',
          },
        ];

  alumniList.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'alumni_records', id), {
      ...rest,
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const groups = [
    {
      id: pid('grp_2024'),
      name: `Forum Angkatan 2024 · ${schoolShort}`,
      graduationYear: '2024',
      category: 'Forum Angkatan' as const,
      description: `Ruang silaturahmi, berbagi kabar kampus/pekerjaan, dan koordinasi temu kangen alumni angkatan 2024 ${schoolShort}.`,
      memberCount: 48,
      isPinned: true,
      createdByName: 'Koordinator Alumni 2024',
    },
    {
      id: pid('grp_2025'),
      name: `Forum Angkatan 2025 · ${schoolShort}`,
      graduationYear: '2025',
      category: 'Forum Angkatan' as const,
      description: `Komunitas alumni lulusan 2025 untuk informasi perkuliahan, beasiswa, dan mentoring adik kelas.`,
      memberCount: 54,
      isPinned: false,
      createdByName: 'Pengurus Ikatan Alumni',
    },
    {
      id: pid('grp_lintas'),
      name: `Ikatan Alumni Lintas Angkatan & Reuni Akbar`,
      graduationYear: 'Semua',
      category: 'Reuni & Acara' as const,
      description: `Grup resmi lintas angkatan ${schoolShort} untuk membahas agenda reuni akbar, bakti sosial, serta jejaring karier.`,
      memberCount: 165,
      isPinned: true,
      createdByName: 'Panitia Reuni Sekolah',
    },
  ];

  groups.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'alumni_groups', id), {
      ...rest,
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  });

  const posts = [
    {
      id: pid('pst_1'),
      groupId: pid('grp_2024'),
      graduationYear: '2024',
      authorUid: uid,
      authorName: alumniList[0]?.fullName || 'Pengurus Alumni',
      authorRole: 'Alumni',
      authorCohort: 'Angkatan 2024',
      title: 'Salam hangat untuk teman-teman Angkatan 2024 & rencana buka bersama / reuni!',
      content: `Halo rekan-rekan angkatan 2024 ${schoolShort}! Yuk isi polling rencana reuni di tab Polling Acara Reuni agar panitia bisa mengonfirmasi tanggal dan aula sekolah.`,
      postType: 'Pengumuman Reuni' as const,
    },
    {
      id: pid('pst_2'),
      groupId: pid('grp_2025'),
      graduationYear: '2025',
      authorUid: uid,
      authorName: alumniList[1]?.fullName || 'Koordinator Angkatan 2025',
      authorRole: 'Alumni',
      authorCohort: 'Angkatan 2025',
      title: 'Sharing Informasi Beasiswa & Jalur Masuk Kampus Negeri 2026',
      content: 'Bagi adik kelas XII atau teman-teman angkatan 2025 yang butuh review portofolio SNBT/SNBP atau persiapan masuk perguruan tinggi sekitar Karawang/Bandung, silakan tulis pertanyaan di sini.',
      postType: 'Lowongan & Info' as const,
    },
    {
      id: pid('pst_3'),
      groupId: pid('grp_lintas'),
      graduationYear: 'Semua',
      authorUid: uid,
      authorName: 'Panitia Reuni Sekolah',
      authorRole: 'Super Admin',
      authorCohort: 'Lintas Angkatan',
      title: `Pendataan Tracer Study & Persiapan Reuni Akbar ${schoolShort}`,
      content: `Mohon seluruh alumni memperbarui data universitas/instansi kerja terbaru pada tab Direktori Alumni serta ikut memilih jadwal acara reuni melalui polling resmi.`,
      postType: 'Diskusi' as const,
    },
  ];

  posts.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'alumni_posts', id), {
      ...rest,
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  });

  const polls = [
    {
      id: pid('poll_reuni_1'),
      title: `Penentuan Jadwal Reuni Akbar Alumni ${schoolShort} 2026`,
      description: 'Pilih hari dan waktu yang paling memungkinkan bagi mayoritas alumni lintas angkatan.',
      graduationYear: 'Semua',
      groupId: pid('grp_lintas'),
      eventTopic: 'Tanggal Acara' as const,
      options: [
        unit.level === 'SMA'
          ? 'Sabtu, 19 Desember 2026 · Kampus SMA Panca Moral - Cikampek'
          : `Sabtu, 19 Desember 2026 · Aula ${schoolShort}`,
        'Minggu, 27 Desember 2026 · Pagi s/d Siang',
        'Sabtu, 9 Januari 2027 · Libur Semester Mahasiswa',
      ],
      closesAt: '2026-12-10',
      isClosed: false,
      createdByName: 'Panitia Reuni Sekolah',
    },
    {
      id: pid('poll_reuni_2'),
      title: 'Konsep & Lokasi Temu Kangen Angkatan 2024',
      description: 'Voting konsep acara reuni khusus angkatan 2024 agar nyaman dan berkesan.',
      graduationYear: '2024',
      groupId: pid('grp_2024'),
      eventTopic: 'Konsep Kegiatan' as const,
      options: [
        unit.level === 'SMA'
          ? 'Campus Tour Kelas Ber-AC & Ramah Tamah di Aula SMA Panca Moral - Cikampek'
          : 'Ramah Tamah Guru & Makan Siang Bersama di Sekolah',
        'Temu Kangen Santai di Kafe Area Cikampek Selatan',
        'Bakti Sosial Perpustakaan Sekolah + Sharing Karier Siswa XII',
      ],
      closesAt: '2026-12-15',
      isClosed: false,
      createdByName: 'Koordinator Alumni 2024',
    },
  ];

  polls.forEach(({ id, ...rest }) => {
    batch.set(doc(db, 'alumni_polls', id), {
      ...rest,
      schoolId,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  });
}

export async function seedDefaultAlumniData(targetLevel?: SchoolLevel): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const level = targetLevel || getActiveSchoolLevel();
  const unit = getSchoolUnitConfig(level);
  const batch = writeBatch(db);
  appendAlumniSeedToBatch(batch, unit, user.uid);
  await batch.commit();
}


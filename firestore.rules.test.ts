/**
 * Security Rules Verification Suite (Phase 0 TDD Spec)
 * Memverifikasi seluruh "Dirty Dozen" adversarial payloads terhadap firestore.rules.
 * Dapat dijalankan dengan Firebase Rules Unit Testing Emulator.
 */

export const dirtyDozenPayloads = [
  {
    name: '01. Privilege Escalation on Signup',
    path: '/users/user_biasa_1',
    operation: 'create',
    auth: { uid: 'user_biasa_1', email: 'siswa@sekolah.sch.id', email_verified: true },
    payload: {
      uid: 'user_biasa_1',
      displayName: 'Siswa Uji',
      email: 'siswa@sekolah.sch.id',
      role: 'super_admin',
      status: 'Aktif',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Role Self-Promotion on Update',
    path: '/users/user_biasa_1',
    operation: 'update',
    auth: { uid: 'user_biasa_1', email: 'siswa@sekolah.sch.id', email_verified: true },
    payload: { role: 'admin_sekolah' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Unverified Email Spoof',
    path: '/students/stu_spoof',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'alianahtkit@gmail.com', email_verified: false },
    payload: { nis: '999', fullName: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Shadow Field Injection',
    path: '/students/stu_shadow',
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'alianahtkit@gmail.com', email_verified: true },
    payload: { nis: '1001', nisn: '001', fullName: 'Budi', shadowFlag: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Path Variable ID Poisoning',
    path: `/students/${'a'.repeat(160)}`,
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'alianahtkit@gmail.com', email_verified: true },
    payload: { nis: '1002' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Blanket List Query Scraping',
    path: '/students',
    operation: 'list',
    auth: { uid: 'parent_a', email: 'ortu.a@gmail.com', email_verified: true },
    query: 'unfiltered_collection_scan',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Cross-Parent Grade Read',
    path: '/grades/grade_child_b',
    operation: 'get',
    auth: { uid: 'parent_a', email: 'ortu.a@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Fake Timestamp Backdating',
    path: '/announcements/ann_fake_time',
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'alianahtkit@gmail.com', email_verified: true },
    payload: { title: 'Test', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Immutable Ownership Hijack',
    path: '/students/stu_1',
    operation: 'update',
    auth: { uid: 'staff_uid', email: 'staff@sekolah.sch.id', email_verified: true },
    payload: { createdBy: 'other_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Oversized String Payload',
    path: '/books/book_big',
    operation: 'create',
    auth: { uid: 'admin_uid', email: 'alianahtkit@gmail.com', email_verified: true },
    payload: { title: 'X'.repeat(5000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Terminal State Bypass on Approved Report Card',
    path: '/grades/grade_approved',
    operation: 'update',
    auth: { uid: 'guru_1', email: 'guru@sekolah.sch.id', email_verified: true },
    payload: { finalScore: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Audit Log Tampering (Delete)',
    path: '/audit_logs/log_1',
    operation: 'delete',
    auth: { uid: 'admin_uid', email: 'alianahtkit@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];

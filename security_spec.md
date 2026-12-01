# Spesifikasi Keamanan Firestore — EDUSMART

## 1. Invarian Data (Data Invariants)
1. **Integritas Identitas & Anti-Eskalasi Role**: Pengguna baru hanya dapat mendaftarkan profil dirinya (`uid == request.auth.uid`) dengan role default `siswa`, kecuali email terverifikasi pemilik sistem (`alianahtkit@gmail.com`) yang berhak menjadi `super_admin`. Pengguna biasa tidak dapat mengubah field `role`, `uid`, atau `status` miliknya sendiri.
2. **Isolasi PII & Portal Orang Tua**: Koleksi sensitif (`users`, `students`, `employees`, `attendance`, `grades`, `finance_records`, `submissions`, `payroll_leaves`, `audit_logs`, `admissions`) tidak pernah mengizinkan `allow read` atau `allow list` secara terbuka. Orang tua (`parentUid`) dan siswa (`studentUid`) hanya dapat membaca/melist data milik dirinya atau anak yang tertaut dengan `request.auth.uid`.
3. **Integritas Temporal & Immutability**: Setiap dokumen mencatat `createdAt` dengan `request.time` (server timestamp) dan `createdBy == request.auth.uid`. Field `createdAt`, `createdBy`, dan `schoolId` bersifat immutable pada operasi update.
4. **Anti-Shadow Update & Anti-Resource Poisoning**: Seluruh path ID divalidasi dengan `isValidId()` (`^[a-zA-Z0-9_\-]+$`, maks 128 karakter), seluruh field teks memiliki batas `.size()`, dan seluruh `create`/`update` memakai `isValid[Entity]()` dengan `keys().hasAll(...)` + `keys().hasOnly(...)` serta `affectedKeys().hasOnly(...)`.
5. **Email Verification Gate**: Seluruh operasi tulis mewajibkan `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: User biasa mengirim `{ uid: auth.uid, role: 'super_admin', ... }` ke `/users/{uid}` -> **PERMISSION_DENIED**.
2. **Role Self-Promotion on Update**: User biasa mengirim update `{ role: 'admin_sekolah' }` pada profilnya sendiri -> **PERMISSION_DENIED**.
3. **Unverified Email Spoof**: Token dengan `email: 'alianahtkit@gmail.com'` tetapi `email_verified: false` mencoba menulis `/students/s1` -> **PERMISSION_DENIED**.
4. **Shadow Field Injection**: Payload create siswa menyertakan field liar `{ isBypassed: true }` -> **PERMISSION_DENIED**.
5. **Path Variable ID Poisoning**: Membuat dokumen di `/students/` dengan ID 200+ karakter atau karakter `../admin` -> **PERMISSION_DENIED**.
6. **Blanket List Query Scraping**: Orang tua mencoba `getDocs(collection(db, 'students'))` tanpa filter `where('parentUid', '==', uid)` -> **PERMISSION_DENIED**.
7. **Cross-Parent Data Access**: Orang tua A mencoba `getDoc(doc(db, 'grades', 'grade_anak_B'))` -> **PERMISSION_DENIED**.
8. **Fake Timestamp Backdating**: Payload create menyertakan `createdAt: Timestamp(2020-01-01)` alih-alih `serverTimestamp()` -> **PERMISSION_DENIED**.
9. **Immutable Ownership Hijack**: Update dokumen siswa mencoba mengubah `createdBy` ke UID lain -> **PERMISSION_DENIED**.
10. **Payload Oversize / Denial of Wallet**: Mengirim string `fullName` 50.000 karakter -> **PERMISSION_DENIED**.
11. **Terminal State Bypass**: Non-admin mencoba memodifikasi status nilai rapor yang sudah `Disetujui Kepala Sekolah` -> **PERMISSION_DENIED**.
12. **Audit Log Tampering**: User atau staff mencoba menghapus atau mengubah dokumen di `/audit_logs/{logId}` -> **PERMISSION_DENIED**.

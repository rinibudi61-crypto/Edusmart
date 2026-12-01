import React, { useEffect, useState } from 'react';
import {
  X, Shield, Save, KeyRound, Eye, EyeOff, CheckCircle2, XCircle, Clock, AlertTriangle,
} from 'lucide-react';
import {
  EmailAuthProvider, linkWithCredential, reauthenticateWithCredential, updatePassword,
} from 'firebase/auth';
import { ROLE_LABELS, UserProfile } from '../types/edusmart.ts';
import { auth, updateDocument, recordAuditLog } from '../lib/firebase.ts';
import {
  DEFAULT_PASSWORD_POLICY, formatPasswordPolicySummary, getPasswordExpirationStatus,
  mapFirebaseAuthError, PasswordPolicy, validatePasswordAgainstPolicy,
} from '../lib/passwordPolicy.ts';

export function ProfileModal({
  open,
  userProfile,
  passwordPolicy = DEFAULT_PASSWORD_POLICY,
  initialTab = 'profile',
  onClose,
  onUpdated,
  notify,
}: {
  open: boolean;
  userProfile: UserProfile;
  passwordPolicy?: PasswordPolicy;
  initialTab?: 'profile' | 'security';
  onClose: () => void;
  onUpdated: (updated: Partial<UserProfile>) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [modalTab, setModalTab] = useState<'profile' | 'security'>(initialTab);
  const [displayName, setDisplayName] = useState(userProfile.displayName);
  const [phone, setPhone] = useState(userProfile.phone || '');
  const [saving, setSaving] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const hasPasswordProvider = Boolean(
    auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const expirationStatus = getPasswordExpirationStatus(
    userProfile.passwordUpdatedAt,
    passwordPolicy
  );
  const validation = validatePasswordAgainstPolicy(newPassword, passwordPolicy);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  useEffect(() => {
    if (open) {
      setModalTab(initialTab);
      setDisplayName(userProfile.displayName);
      setPhone(userProfile.phone || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
    }
  }, [open, userProfile, initialTab]);

  if (!open) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      notify('error', 'Nama lengkap tidak boleh kosong.');
      return;
    }
    setSaving(true);
    try {
      await updateDocument(
        'users',
        userProfile.uid,
        {
          displayName: displayName.trim(),
          phone: phone.trim(),
          photoUrl: userProfile.photoUrl || '',
        },
        true
      );
      await recordAuditLog(displayName.trim(), userProfile.role, 'UPDATE', 'Profil Pengguna', 'Memperbarui profil pengguna');
      onUpdated({ displayName: displayName.trim(), phone: phone.trim() });
      notify('success', 'Profil pengguna berhasil diperbarui.');
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) {
      notify('error', 'Sesi login tidak ditemukan. Silakan masuk ulang.');
      return;
    }

    if (!validation.valid) {
      notify('error', validation.errors[0] || 'Kata sandi baru belum memenuhi kebijakan keamanan sekolah.');
      return;
    }

    if (!passwordsMatch) {
      notify('error', 'Konfirmasi kata sandi tidak cocok dengan kata sandi baru.');
      return;
    }

    if (hasPasswordProvider && !currentPassword) {
      notify('error', 'Masukkan kata sandi Anda saat ini untuk verifikasi.');
      return;
    }

    setSavingPassword(true);
    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(userProfile.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, cred);
        await updatePassword(auth.currentUser, newPassword);
      } else {
        const cred = EmailAuthProvider.credential(userProfile.email, newPassword);
        await linkWithCredential(auth.currentUser, cred);
      }

      const nowIso = new Date().toISOString();
      await updateDocument(
        'users',
        userProfile.uid,
        { passwordUpdatedAt: nowIso },
        true
      );
      await recordAuditLog(
        userProfile.displayName,
        userProfile.role,
        'PASSWORD_CHANGE',
        'Keamanan Akun',
        hasPasswordProvider ? 'Memperbarui kata sandi akun sesuai kebijakan sekolah' : 'Menautkan kata sandi login email pada akun'
      );
      onUpdated({ passwordUpdatedAt: nowIso });
      notify('success', 'Kata sandi berhasil diperbarui dan memenuhi kebijakan keamanan sekolah.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      notify('error', mapFirebaseAuthError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 no-print overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Ubah Profil &amp; Keamanan Akun</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1 mb-5 w-full">
          <button
            type="button"
            onClick={() => setModalTab('profile')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              modalTab === 'profile'
                ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Profil Pengguna
          </button>
          <button
            type="button"
            onClick={() => setModalTab('security')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              modalTab === 'security'
                ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Kata Sandi &amp; Kebijakan
          </button>
        </div>

        {modalTab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nama Lengkap</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email Akun</label>
                <input
                  type="email"
                  value={userProfile.email}
                  disabled
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Peran Sistem (RBAC)</label>
                <input
                  type="text"
                  value={ROLE_LABELS[userProfile.role]}
                  disabled
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nomor Telepon / WhatsApp</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-brand dark:text-brand-light shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">Kebijakan Keamanan Aktif: </span>
                {formatPasswordPolicySummary(passwordPolicy)}.
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            {/* Status Masa Berlaku */}
            <div
              className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                hasPasswordProvider && expirationStatus.expired
                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                  : hasPasswordProvider && expirationStatus.expiringSoon
                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {hasPasswordProvider && expirationStatus.expired ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-4 h-4 text-brand dark:text-brand-light shrink-0 mt-0.5" />
              )}
              <div>
                {hasPasswordProvider ? (
                  <>
                    <div className="font-semibold">
                      {expirationStatus.expired
                        ? 'Kata sandi Anda telah kedaluwarsa'
                        : expirationStatus.expiringSoon
                        ? `Kata sandi akan kedaluwarsa dalam ${expirationStatus.daysRemaining} hari`
                        : 'Status Masa Berlaku Kata Sandi'}
                    </div>
                    <div className="mt-0.5">
                      {expirationStatus.enabled
                        ? expirationStatus.expiresAtDate
                          ? `Berlaku sampai ${expirationStatus.expiresAtDate} (kebijakan ${passwordPolicy.expirationDays} hari).`
                          : `Kebijakan rotasi kata sandi: setiap ${passwordPolicy.expirationDays} hari.`
                        : 'Kebijakan kedaluwarsa kata sandi tidak diaktifkan oleh admin.'}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-semibold text-slate-900 dark:text-white">Autentikasi Google Single Sign-On Aktif</div>
                    <div className="mt-0.5">
                      Akun ini masuk melalui Google SSO. Anda juga dapat menambahkan kata sandi email di bawah ini sesuai kebijakan keamanan sekolah (jika login Email/Password diaktifkan di Firebase).
                    </div>
                  </>
                )}
              </div>
            </div>

            {hasPasswordProvider && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kata Sandi Saat Ini
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  placeholder="Masukkan kata sandi lama Anda"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {hasPasswordProvider ? 'Kata Sandi Baru' : 'Atur Kata Sandi Email'}
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  placeholder="Masukkan kata sandi baru"
                  className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Konfirmasi Kata Sandi Baru
              </label>
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                placeholder="Ulangi kata sandi baru"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              {confirmPassword && !passwordsMatch && (
                <p className="text-[11px] text-red-600 mt-1">Konfirmasi kata sandi tidak cocok.</p>
              )}
            </div>

            {/* Live Policy Checklist */}
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Syarat Keamanan Kata Sandi</span>
                {newPassword && (
                  <span className="font-medium text-brand dark:text-brand-light">
                    {validation.strengthLabel} ({validation.strengthScore}%)
                  </span>
                )}
              </div>
              {validation.checks.map((chk) => (
                <div key={chk.id} className="flex items-center gap-2 text-xs">
                  {chk.passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className={`w-3.5 h-3.5 shrink-0 ${newPassword ? 'text-red-500' : 'text-slate-300 dark:text-slate-600'}`} />
                  )}
                  <span className={chk.passed ? 'text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400'}>
                    {chk.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={savingPassword || !validation.valid || !passwordsMatch}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-brand hover:bg-brand-hover text-white disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {savingPassword ? 'Memperbarui...' : hasPasswordProvider ? 'Perbarui Kata Sandi' : 'Simpan Kata Sandi'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  ShieldCheck, Lock, BookOpen, Users, BarChart3, Moon, Sun, ArrowRight,
  Mail, KeyRound, CheckCircle2, XCircle, Eye, EyeOff, MapPin, Monitor,
} from 'lucide-react';
import { ALL_ROLES, ROLE_LABELS, SchoolLevel } from '../types/edusmart.ts';
import {
  getCachedPasswordPolicy, mapFirebaseAuthError, PasswordPolicy, validatePasswordAgainstPolicy,
} from '../lib/passwordPolicy.ts';
import { getSchoolUnitConfig } from '../lib/schoolUnits.ts';
import {
  probeBrandingUrlsFromStorage,
  resolveEffectiveBrandingAssets,
} from '../lib/storageAssets.ts';
import { UnitSwitcher } from './UnitSwitcher.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export function LoginView({
  darkMode,
  onToggleDark,
  passwordPolicy,
  activeSchoolLevel,
  onChangeSchoolLevel,
}: {
  darkMode: boolean;
  onToggleDark: () => void;
  passwordPolicy?: PasswordPolicy;
  activeSchoolLevel: SchoolLevel;
  onChangeSchoolLevel: (level: SchoolLevel) => void;
}) {
  const unitConfig = getSchoolUnitConfig(activeSchoolLevel);
  const activePolicy = passwordPolicy || getCachedPasswordPolicy();
  const [authMode, setAuthMode] = useState<'google' | 'login' | 'register' | 'reset'>('google');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const initialAssets = resolveEffectiveBrandingAssets(unitConfig, null);
  const [logoSrc, setLogoSrc] = useState(initialAssets.logoUrl);
  const [bgSrc, setBgSrc] = useState(initialAssets.loginBackgroundUrl);
  const [fromStorage, setFromStorage] = useState(
    initialAssets.logoFromStorage || initialAssets.loginBgFromStorage
  );

  useEffect(() => {
    const baseAssets = resolveEffectiveBrandingAssets(unitConfig, null);
    setLogoSrc(baseAssets.logoUrl);
    setBgSrc(baseAssets.loginBackgroundUrl);
    setFromStorage(baseAssets.logoFromStorage || baseAssets.loginBgFromStorage);

    let cancelled = false;
    probeBrandingUrlsFromStorage(unitConfig).then((probed) => {
      if (cancelled) return;
      if (probed.logoUrl) {
        setLogoSrc(probed.logoUrl);
        setFromStorage(true);
      }
      if (probed.loginBackgroundUrl) {
        setBgSrc(probed.loginBackgroundUrl);
        setFromStorage(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [unitConfig]);

  const passwordValidation = validatePasswordAgainstPolicy(password, activePolicy);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (authMode === 'reset') {
      if (!email.trim()) {
        setErrorMsg('Masukkan alamat email akun Anda.');
        return;
      }
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, email.trim());
        setInfoMsg('Tautan reset kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam.');
      } catch (err) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (authMode === 'register') {
      if (!displayName.trim()) {
        setErrorMsg('Nama lengkap wajib diisi.');
        return;
      }
      if (!passwordValidation.valid) {
        setErrorMsg(passwordValidation.errors[0] || 'Kata sandi belum memenuhi syarat keamanan sekolah.');
        return;
      }
      if (!passwordsMatch) {
        setErrorMsg('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: displayName.trim() });
        await sendEmailVerification(cred.user);
        setInfoMsg('Akun berhasil dibuat. Silakan klik tautan verifikasi pada email Anda sebelum melanjutkan.');
      } catch (err) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setErrorMsg('Masukkan email dan kata sandi Anda.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden">
      {/* Firebase Storage / Local Campus Background Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-20 dark:opacity-15"
      >
        <img
          src={bgSrc}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => {
            if (bgSrc !== unitConfig.defaultLoginBgPath) {
              setBgSrc(unitConfig.defaultLoginBgPath);
            }
          }}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-50/90 via-slate-50/75 to-slate-100/90 dark:from-slate-950/95 dark:via-slate-950/85 dark:to-slate-900/95" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 w-full border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-3 sm:gap-6">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <img
            src={logoSrc}
            alt={`Logo ${unitConfig.defaultSchoolName}`}
            referrerPolicy="no-referrer"
            onError={() => {
              if (logoSrc !== unitConfig.defaultLogoPath) {
                setLogoSrc(unitConfig.defaultLogoPath);
              }
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold tracking-tight text-brand dark:text-white truncate">
              {unitConfig.defaultSchoolName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Aplikasi Manajemen Sekolah · NPSN {unitConfig.defaultNpsn}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {unitConfig.shortLabel} · {unitConfig.gradeRangeLabel}
          </span>
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={onToggleDark}
            className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Ubah tema"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
        {/* Left Auth Card */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-xl p-7">
            <div className="flex items-center gap-3 mb-4">
              <img
                src={logoSrc}
                alt={`Emblem ${unitConfig.defaultSchoolName}`}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (logoSrc !== unitConfig.defaultLogoPath) {
                    setLogoSrc(unitConfig.defaultLogoPath);
                  }
                }}
                className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 dark:border-slate-700 p-1 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-brand-secondary dark:text-brand-light truncate">
                  {unitConfig.defaultSchoolName} · NPSN {unitConfig.defaultNpsn}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
                  Aplikasi Manajemen Sekolah
                </h1>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
              {unitConfig.description}
            </p>

            {/* Auth Method Switcher */}
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1 mb-5 w-full">
              <button
                type="button"
                onClick={() => { setAuthMode('google'); setErrorMsg(''); setInfoMsg(''); }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  authMode === 'google'
                    ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Akun Google
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setErrorMsg(''); setInfoMsg(''); }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  authMode !== 'google'
                    ? 'bg-white dark:bg-slate-900 text-brand dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Email &amp; Kata Sandi
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="mb-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
                {infoMsg}
              </div>
            )}

            {authMode === 'google' ? (
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full py-3 px-4 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>{loading ? 'Memverifikasi Sesi...' : 'Masuk dengan Akun Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                {authMode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Nama sesuai data sekolah"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Pengguna
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@sekolah.sch.id"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {authMode !== 'reset' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="w-full pl-9 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {authMode === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Konfirmasi Kata Sandi
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Syarat Kata Sandi Sekolah</span>
                        {password && (
                          <span className="font-medium text-brand dark:text-brand-light">
                            {passwordValidation.strengthLabel}
                          </span>
                        )}
                      </div>
                      {passwordValidation.checks.map((chk) => (
                        <div key={chk.id} className="flex items-center gap-1.5 text-[11px]">
                          {chk.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <XCircle className={`w-3.5 h-3.5 shrink-0 ${password ? 'text-red-500' : 'text-slate-300 dark:text-slate-600'}`} />
                          )}
                          <span className={chk.passed ? 'text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400'}>
                            {chk.label}
                          </span>
                        </div>
                      ))}
                      {activePolicy.expirationDays > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                          Masa berlaku sandi sekolah: setiap {activePolicy.expirationDays} hari.
                        </div>
                      )}
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={
                    loading ||
                    (authMode === 'register' && (!passwordValidation.valid || !passwordsMatch))
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-55 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>
                    {loading
                      ? 'Memproses...'
                      : authMode === 'register'
                      ? 'Daftar Akun Baru'
                      : authMode === 'reset'
                      ? 'Kirim Email Reset Sandi'
                      : 'Masuk dengan Email'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                  {authMode !== 'login' ? (
                    <button
                      type="button"
                      onClick={() => { setAuthMode('login'); setErrorMsg(''); setInfoMsg(''); }}
                      className="text-brand dark:text-brand-light font-medium hover:underline cursor-pointer"
                    >
                      Sudah punya akun? Masuk
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setAuthMode('register'); setErrorMsg(''); setInfoMsg(''); }}
                      className="text-brand dark:text-brand-light font-medium hover:underline cursor-pointer"
                    >
                      Daftar Akun Baru
                    </button>
                  )}

                  {authMode !== 'reset' && (
                    <button
                      type="button"
                      onClick={() => { setAuthMode('reset'); setErrorMsg(''); setInfoMsg(''); }}
                      className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Lupa kata sandi?
                    </button>
                  )}
                </div>
              </form>
            )}

            <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                <Lock className="w-4 h-4 text-brand dark:text-brand-light shrink-0 mt-0.5" />
                <span>
                  Autentikasi terproteksi Firebase Auth dengan verifikasi email, kebijakan kata sandi, dan kontrol akses 10 peran (RBAC).
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">Peran Tersedia: </span>
                {ALL_ROLES.map((r) => ROLE_LABELS[r]).join(' · ')}
              </div>
            </div>
          </div>
        </div>

        {/* Right Editorial Campus Showcase & Jenjang Selector */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Campus Photo Showcase */}
          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[280px] flex-1 bg-slate-900">
            <img
              src={bgSrc}
              alt={`Gedung Sekolah ${unitConfig.defaultSchoolName}`}
              referrerPolicy="no-referrer"
              onError={() => {
                if (bgSrc !== unitConfig.defaultLoginBgPath) {
                  setBgSrc(unitConfig.defaultLoginBgPath);
                }
              }}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent flex flex-col justify-between p-6 sm:p-7 text-white">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 bg-black/45 backdrop-blur-sm border border-white/15 rounded-lg px-3 py-1.5">
                  <img
                    src={logoSrc}
                    alt={unitConfig.defaultSchoolName}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (logoSrc !== unitConfig.defaultLogoPath) {
                        setLogoSrc(unitConfig.defaultLogoPath);
                      }
                    }}
                    className="w-6 h-6 rounded object-contain bg-white p-0.5"
                  />
                  <span className="text-xs font-semibold">{unitConfig.defaultSchoolName}</span>
                </div>
                <span className="text-[11px] text-white/80 font-mono">
                  {fromStorage ? 'Aset Firebase Storage' : `NPSN ${unitConfig.defaultNpsn}`}
                </span>
              </div>

              <div>
                <p className="text-xs text-white/85 flex items-center gap-1.5 mb-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{unitConfig.defaultAddress}</span>
                </p>
                <h2 className="text-xl sm:text-2xl font-bold leading-snug max-w-xl text-balance">
                  Administrasi Akademik, Alumni, Keuangan, dan Portal Wali Murid Secara Real-Time
                </h2>
                <p className="text-xs text-white/85 mt-2 flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 shrink-0" />
                  <span>Fasilitas: {unitConfig.defaultFacilitiesNote}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Unit Jenjang Switcher (SD / SMP / SMA / SMK Separate Applications) */}
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <UnitSwitcher
              activeLevel={activeSchoolLevel}
              onSelectLevel={onChangeSchoolLevel}
              variant="portal"
            />
          </div>

          {/* Feature Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <Users className="w-5 h-5 text-brand dark:text-brand-light mb-2" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Manajemen Alumni</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Tracer study lulusan, forum diskusi tiap angkatan, dan polling acara reuni sekolah.
              </p>
            </div>
            <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <BookOpen className="w-5 h-5 text-brand dark:text-brand-light mb-2" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Akademik &amp; CBT</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Jadwal anti-bentrok, e-learning kuis otomatis, leger nilai, &amp; cetak rapor PDF.
              </p>
            </div>
            <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <BarChart3 className="w-5 h-5 text-brand dark:text-brand-light mb-2" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Keuangan &amp; Laporan</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Tagihan SPP, cicilan, kwitansi, kas, serta ekspor Excel dan backup JSON.
              </p>
            </div>
          </div>

          {/* Browser & Android PWA Access Banner */}
          <PWAInstallButton variant="banner" />
        </div>
      </main>
    </div>
  );
}

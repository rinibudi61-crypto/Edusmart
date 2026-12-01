import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { AlertTriangle, KeyRound, MailCheck } from 'lucide-react';
import {
  auth, db, fetchCollectionSafe, getActiveSchoolId, getActiveSchoolLevel,
  getActiveSettingsDocId, handleFirestoreError, onSnapshotsInSync, OperationType,
  setActiveSchoolLevel, subscribeCollectionRealtime, testConnection, where, recordAuditLog,
} from './lib/firebase.ts';
import { seedDefaultAlumniData, seedInitialSchoolData } from './lib/seedData.ts';
import {
  getSchoolUnitConfig,
  SCHOOL_UNIT_CONFIGS,
} from './lib/schoolUnits.ts';
import {
  isCurrentBrandingStorageUrl,
  resolveEffectiveBrandingAssets,
  saveCachedBrandingUrls,
  uploadDefaultAssetsToFirebaseStorage,
} from './lib/storageAssets.ts';
import {
  AcademicYear, Admission, AlumniDiscussionGroup, AlumniDiscussionPost,
  AlumniPollVote, AlumniRecord, AlumniReunionPoll, Announcement, Attendance,
  AuditLog, Book, BookLoan, DEFAULT_ROLE_MODULES, ElearningItem, Employee,
  Extracurricular, FinanceRecord, GradeRecord, HelpFaq, InventoryItem, ModuleKey,
  PayrollLeave, RolePermission, Schedule, SchoolClass, SchoolLevel, SchoolSettings,
  Student, Submission, Subject, UserProfile, UserRole,
} from './types/edusmart.ts';
import { applyBrandTheme, BrandThemeId, getStoredBrandTheme, isValidBrandTheme } from './lib/themes.ts';
import {
  extractPasswordPolicy, getCachedPasswordPolicy, getPasswordExpirationStatus, saveCachedPasswordPolicy,
} from './lib/passwordPolicy.ts';
import {
  fetchHelpFaqs, seedDefaultHelpFaqs, sortHelpFaqs,
} from './lib/helpCenterData.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ToastContainer, ToastItem } from './components/ToastAndModal.tsx';
import { LoginView } from './components/LoginView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { Header } from './components/Header.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { MobileBottomNav } from './components/MobileBottomNav.tsx';
import { DashboardView } from './modules/DashboardView.tsx';
import { StudentsView } from './modules/StudentsView.tsx';
import { EmployeesView } from './modules/EmployeesView.tsx';
import { AcademicsView } from './modules/AcademicsView.tsx';
import { AttendanceView } from './modules/AttendanceView.tsx';
import { ElearningView } from './modules/ElearningView.tsx';
import { GradesReportView } from './modules/GradesReportView.tsx';
import { FinanceView } from './modules/FinanceView.tsx';
import { LibraryView, InventoryView } from './modules/LibraryInventoryView.tsx';
import { PpdbView, ExtracurricularView } from './modules/PpdbEkskulView.tsx';
import { AlumniView } from './modules/AlumniView.tsx';
import { CommunicationView, ReportsCenterView } from './modules/CommunicationReportsView.tsx';
import { ParentPortalView } from './modules/ParentPortalView.tsx';
import { HelpCenterView } from './modules/HelpCenterView.tsx';
import { SettingsSecurityView } from './modules/SettingsSecurityView.tsx';

const BOOTSTRAP_ADMIN_EMAIL = 'alianahtkit@gmail.com';

function EduSmartShell() {
  const [activeSchoolLevel, setActiveSchoolLevelState] = useState<SchoolLevel>(() => getActiveSchoolLevel());
  const activeUnit = useMemo(() => getSchoolUnitConfig(activeSchoolLevel), [activeSchoolLevel]);
  const storageSyncAttemptedRef = useRef<Record<string, boolean>>({});

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [simulatedRole, setSimulatedRole] = useState<UserRole>('super_admin');
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<'profile' | 'security'>('profile');
  const [darkMode, setDarkMode] = useState(false);
  const [brandTheme, setBrandTheme] = useState<BrandThemeId>(() => applyBrandTheme(getStoredBrandTheme()).id);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const pendingSourcesRef = useRef<Set<string>>(new Set());
  const hadPendingWritesRef = useRef(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Live Firestore collections state (isolated per active jenjang/unit)
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [rolePermissions, setRolePermissions] = useState<RolePermission[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [elearningItems, setElearningItems] = useState<ElearningItem[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [financeRecords, setFinanceRecords] = useState<FinanceRecord[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [bookLoans, setBookLoans] = useState<BookLoan[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [alumniRecords, setAlumniRecords] = useState<AlumniRecord[]>([]);
  const [alumniGroups, setAlumniGroups] = useState<AlumniDiscussionGroup[]>([]);
  const [alumniPosts, setAlumniPosts] = useState<AlumniDiscussionPost[]>([]);
  const [alumniPolls, setAlumniPolls] = useState<AlumniReunionPoll[]>([]);
  const [alumniPollVotes, setAlumniPollVotes] = useState<AlumniPollVote[]>([]);
  const [extracurriculars, setExtracurriculars] = useState<Extracurricular[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [payrollLeaves, setPayrollLeaves] = useState<PayrollLeave[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [helpFaqs, setHelpFaqs] = useState<HelpFaq[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const toggleDark = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  };

  const handleChangeBrandTheme = useCallback((next: BrandThemeId) => {
    applyBrandTheme(next);
    setBrandTheme(next);
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (!u) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      if (!u.emailVerified) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', u.uid);
        const snap = await getDoc(userRef);
        const isOwner = u.email === BOOTSTRAP_ADMIN_EMAIL && u.emailVerified;

        if (!snap.exists()) {
          const initialRole: UserRole = isOwner ? 'super_admin' : 'siswa';
          const hasPassword = u.providerData?.some((p) => p.providerId === 'password');
          const newProfile: UserProfile = {
            uid: u.uid,
            displayName: u.displayName || u.email?.split('@')[0] || 'Pengguna Sekolah',
            email: u.email || '',
            role: initialRole,
            phone: '',
            linkedStudentId: '',
            photoUrl: u.photoURL || '',
            status: 'Aktif',
            ...(hasPassword ? { passwordUpdatedAt: new Date().toISOString() } : {}),
            schoolId: getActiveSchoolId(),
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (hasPassword) {
            await recordAuditLog(
              newProfile.displayName,
              newProfile.role,
              'PASSWORD_CHANGE',
              'Keamanan Akun',
              'Mengatur kata sandi awal saat pendaftaran akun email'
            );
          }
          setUserProfile(newProfile);
          setSimulatedRole(initialRole);
        } else {
          const existing = snap.data() as UserProfile;
          setUserProfile(existing);
          setSimulatedRole(existing.role);
        }
      } catch (err) {
        console.error('Gagal memuat profil pengguna:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const handleSwitchSchoolLevel = useCallback(
    (nextLevel: SchoolLevel) => {
      if (nextLevel === activeSchoolLevel) return;
      const nextUnit = setActiveSchoolLevel(nextLevel);
      setSettings(null);
      setRolePermissions([]);
      setAcademicYears([]);
      setClasses([]);
      setSubjects([]);
      setSchedules([]);
      setStudents([]);
      setEmployees([]);
      setAttendance([]);
      setElearningItems([]);
      setSubmissions([]);
      setGrades([]);
      setFinanceRecords([]);
      setBooks([]);
      setBookLoans([]);
      setInventory([]);
      setAdmissions([]);
      setAlumniRecords([]);
      setAlumniGroups([]);
      setAlumniPosts([]);
      setAlumniPolls([]);
      setAlumniPollVotes([]);
      setExtracurriculars([]);
      setAnnouncements([]);
      setPayrollLeaves([]);
      setAuditLogs([]);
      setHelpFaqs([]);
      handleChangeBrandTheme(nextUnit.defaultTheme);
      setActiveSchoolLevelState(nextLevel);
      notify('info', `Beralih ke aplikasi ${nextUnit.appTitle} (${nextUnit.gradeRangeLabel}).`);
    },
    [activeSchoolLevel, handleChangeBrandTheme, notify]
  );

  const updatePendingSyncSource = useCallback((sourceKey: string, hasPendingWrites: boolean) => {
    const set = pendingSourcesRef.current;
    const had = set.has(sourceKey);
    if (hasPendingWrites && !had) {
      set.add(sourceKey);
      hadPendingWritesRef.current = true;
      setPendingSyncCount(set.size);
    } else if (!hasPendingWrites && had) {
      set.delete(sourceKey);
      setPendingSyncCount(set.size);
    }
  }, []);

  const ensureBootstrapAndDefaults = useCallback(async () => {
    if (!firebaseUser || !userProfile || !firebaseUser.emailVerified) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    setLoadingData(true);
    try {
      const currentUnit = SCHOOL_UNIT_CONFIGS[activeSchoolLevel];
      const activeSchoolId = currentUnit.schoolId;
      const settingsDocId = currentUnit.settingsDocId;
      const schoolFilter = [where('schoolId', '==', activeSchoolId)];
      const isBootstrapAdmin = userProfile.email === BOOTSTRAP_ADMIN_EMAIL;
      const isAdminRole =
        isBootstrapAdmin ||
        userProfile.role === 'super_admin' ||
        userProfile.role === 'admin_sekolah' ||
        userProfile.role === 'kepala_sekolah';
      const isSuperOrStaff =
        isBootstrapAdmin ||
        ['super_admin', 'admin_sekolah', 'kepala_sekolah', 'wakil_kepala', 'guru', 'wali_kelas', 'bendahara', 'staff_tu'].includes(userProfile.role);

      const settingsSnap = await getDoc(doc(db, 'school_settings', settingsDocId));
      if (!settingsSnap.exists() && isBootstrapAdmin) {
        await seedInitialSchoolData(activeSchoolLevel);
      } else if (settingsSnap.exists() && activeSchoolLevel === 'SMA' && isBootstrapAdmin) {
        const cur = settingsSnap.data() as SchoolSettings;
        const needsNameUpgrade =
          cur.schoolName === 'SMA Negeri Unggulan Nusantara' ||
          cur.schoolName === 'SMAS Pamor Cikampek' ||
          cur.npsn === '20104589';
        const needsAssetUpgrade =
          !cur.logoUrl ||
          cur.logoUrl.includes('school_emblem_logo') ||
          !cur.loginBackgroundUrl ||
          cur.loginBackgroundUrl.includes('school_campus_hero');
        if (needsNameUpgrade || needsAssetUpgrade) {
          await setDoc(doc(db, 'school_settings', settingsDocId), {
            ...cur,
            schoolName: needsNameUpgrade ? currentUnit.defaultSchoolName : cur.schoolName,
            npsn: cur.npsn === '20104589' || !cur.npsn ? currentUnit.defaultNpsn : cur.npsn,
            address: cur.address || currentUnit.defaultAddress,
            phone: cur.phone || currentUnit.defaultPhone,
            email: cur.email === 'info@smapamor-cikampek.sch.id' || !cur.email ? currentUnit.defaultEmail : cur.email,
            letterheadText: needsNameUpgrade || !cur.letterheadText ? currentUnit.defaultLetterhead : cur.letterheadText,
            integrations: cur.integrations || currentUnit.defaultFacilitiesNote,
            logoUrl: needsAssetUpgrade ? currentUnit.defaultLogoPath : cur.logoUrl,
            loginBackgroundUrl: needsAssetUpgrade ? currentUnit.defaultLoginBgPath : cur.loginBackgroundUrl,
            schoolId: activeSchoolId,
            updatedBy: userProfile.uid,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const [settingsRes, faqRes, alumniGroupsRes, alumniRecsRes] = await Promise.all([
        fetchCollectionSafe<SchoolSettings>('school_settings', schoolFilter),
        fetchCollectionSafe<HelpFaq>('help_faqs', schoolFilter),
        fetchCollectionSafe<AlumniDiscussionGroup>('alumni_groups', schoolFilter),
        fetchCollectionSafe<AlumniRecord>('alumni_records', schoolFilter),
      ]);

      const loadedSettings = settingsRes[0] || null;
      if (
        loadedSettings &&
        isAdminRole &&
        !storageSyncAttemptedRef.current[activeSchoolId] &&
        (!isCurrentBrandingStorageUrl(loadedSettings.logoUrl) ||
          !isCurrentBrandingStorageUrl(loadedSettings.loginBackgroundUrl))
      ) {
        storageSyncAttemptedRef.current[activeSchoolId] = true;
        const uploaded = await uploadDefaultAssetsToFirebaseStorage(currentUnit);
        if (uploaded.logoUrl || uploaded.loginBackgroundUrl) {
          const updatedLogos = {
            logoUrl: uploaded.logoUrl || loadedSettings.logoUrl || currentUnit.defaultLogoPath,
            loginBackgroundUrl:
              uploaded.loginBackgroundUrl ||
              loadedSettings.loginBackgroundUrl ||
              currentUnit.defaultLoginBgPath,
          };
          saveCachedBrandingUrls(activeSchoolId, updatedLogos);
          try {
            await setDoc(doc(db, 'school_settings', settingsDocId), {
              ...loadedSettings,
              ...updatedLogos,
              schoolId: activeSchoolId,
              updatedBy: userProfile.uid,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // ignore settings write error if non-admin
          }
        }
      }

      if (faqRes.length === 0 && isSuperOrStaff) {
        try {
          await seedDefaultHelpFaqs([]);
        } catch {
          // ignore if unauthorized
        }
      }

      if (alumniGroupsRes.length === 0 && alumniRecsRes.length === 0 && isSuperOrStaff) {
        try {
          await seedDefaultAlumniData(activeSchoolLevel);
        } catch {
          // ignore if unauthorized
        }
      }
    } catch (err) {
      console.warn('Sinkronisasi awal jenjang:', err);
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, userProfile, activeSchoolLevel]);

  const loadAllData = useCallback(async () => {
    await ensureBootstrapAndDefaults();
  }, [ensureBootstrapAndDefaults]);

  useEffect(() => {
    if (firebaseUser && userProfile && firebaseUser.emailVerified) {
      ensureBootstrapAndDefaults();
    }
  }, [firebaseUser, userProfile?.uid, userProfile?.role, activeSchoolLevel, ensureBootstrapAndDefaults]);

  useEffect(() => {
    if (!firebaseUser || !userProfile || !firebaseUser.emailVerified) return;

    const currentUnit = getSchoolUnitConfig(activeSchoolLevel);
    const activeSchoolId = currentUnit.schoolId;
    const settingsDocId = currentUnit.settingsDocId;
    const schoolFilter = [where('schoolId', '==', activeSchoolId)];

    const isBootstrapAdmin = userProfile.email === BOOTSTRAP_ADMIN_EMAIL;
    const isAdminRole =
      isBootstrapAdmin ||
      userProfile.role === 'super_admin' ||
      userProfile.role === 'admin_sekolah' ||
      userProfile.role === 'kepala_sekolah';
    const isStaffOrAdmin =
      isBootstrapAdmin ||
      [
        'super_admin', 'admin_sekolah', 'kepala_sekolah', 'wakil_kepala',
        'guru', 'wali_kelas', 'bendahara', 'staff_tu',
      ].includes(userProfile.role);

    const piiFilter = isStaffOrAdmin
      ? schoolFilter
      : userProfile.role === 'orang_tua'
      ? [where('parentUid', '==', userProfile.uid)]
      : [where('studentUid', '==', userProfile.uid)];

    const staffOwnedFilter = isStaffOrAdmin
      ? schoolFilter
      : [where('createdBy', '==', userProfile.uid)];

    const unsubscribers = [
      onSnapshot(
        doc(db, 'school_settings', settingsDocId),
        { includeMetadataChanges: true },
        (snap) => {
          updatePendingSyncSource('school_settings', snap.metadata.hasPendingWrites);
          if (!snap.exists()) return;
          const liveSettings = { id: snap.id, ...(snap.data() as SchoolSettings) };
          setSettings(liveSettings);
          if (isValidBrandTheme(liveSettings.themePreset)) {
            handleChangeBrandTheme(liveSettings.themePreset);
          }
          saveCachedPasswordPolicy(extractPasswordPolicy(liveSettings));
          saveCachedBrandingUrls(activeSchoolId, {
            logoUrl: liveSettings.logoUrl,
            loginBackgroundUrl: liveSettings.loginBackgroundUrl,
          });
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `school_settings/${settingsDocId}`);
        }
      ),
      subscribeCollectionRealtime<UserProfile>(
        'users',
        isBootstrapAdmin
          ? []
          : isAdminRole
          ? schoolFilter
          : [where('uid', '==', userProfile.uid)],
        (rows, meta) => {
          updatePendingSyncSource('users', meta.hasPendingWrites);
          setUsers(rows);
          const own = rows.find((r) => r.uid === firebaseUser.uid);
          if (own) {
            setUserProfile((prev) => {
              if (
                prev &&
                prev.role === own.role &&
                prev.status === own.status &&
                prev.linkedStudentId === own.linkedStudentId &&
                prev.displayName === own.displayName &&
                prev.photoUrl === own.photoUrl
              ) {
                return prev;
              }
              return own;
            });
          }
        }
      ),
      subscribeCollectionRealtime<RolePermission>('role_permissions', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('role_permissions', meta.hasPendingWrites);
        setRolePermissions(rows);
      }),
      subscribeCollectionRealtime<AcademicYear>('academic_years', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('academic_years', meta.hasPendingWrites);
        setAcademicYears(rows);
      }),
      subscribeCollectionRealtime<SchoolClass>('classes', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('classes', meta.hasPendingWrites);
        setClasses(rows);
      }),
      subscribeCollectionRealtime<Subject>('subjects', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('subjects', meta.hasPendingWrites);
        setSubjects(rows);
      }),
      subscribeCollectionRealtime<Schedule>('schedules', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('schedules', meta.hasPendingWrites);
        setSchedules(rows);
      }),
      subscribeCollectionRealtime<ElearningItem>('elearning_items', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('elearning_items', meta.hasPendingWrites);
        setElearningItems(rows);
      }),
      subscribeCollectionRealtime<Book>('books', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('books', meta.hasPendingWrites);
        setBooks(rows);
      }),
      subscribeCollectionRealtime<BookLoan>('book_loans', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('book_loans', meta.hasPendingWrites);
        setBookLoans(rows);
      }),
      subscribeCollectionRealtime<InventoryItem>('inventory', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('inventory', meta.hasPendingWrites);
        setInventory(rows);
      }),
      subscribeCollectionRealtime<Extracurricular>('extracurriculars', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('extracurriculars', meta.hasPendingWrites);
        setExtracurriculars(rows);
      }),
      subscribeCollectionRealtime<Announcement>('announcements', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('announcements', meta.hasPendingWrites);
        setAnnouncements(rows);
      }),
      subscribeCollectionRealtime<HelpFaq>('help_faqs', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('help_faqs', meta.hasPendingWrites);
        setHelpFaqs(sortHelpFaqs(rows));
      }),
      subscribeCollectionRealtime<AlumniDiscussionGroup>('alumni_groups', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('alumni_groups', meta.hasPendingWrites);
        setAlumniGroups(rows);
      }),
      subscribeCollectionRealtime<AlumniDiscussionPost>('alumni_posts', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('alumni_posts', meta.hasPendingWrites);
        setAlumniPosts(rows);
      }),
      subscribeCollectionRealtime<AlumniReunionPoll>('alumni_polls', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('alumni_polls', meta.hasPendingWrites);
        setAlumniPolls(rows);
      }),
      subscribeCollectionRealtime<AlumniPollVote>('alumni_poll_votes', schoolFilter, (rows, meta) => {
        updatePendingSyncSource('alumni_poll_votes', meta.hasPendingWrites);
        setAlumniPollVotes(rows);
      }),
      subscribeCollectionRealtime<Student>('students', piiFilter, (rows, meta) => {
        updatePendingSyncSource('students', meta.hasPendingWrites);
        setStudents(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<Employee>('employees', staffOwnedFilter, (rows, meta) => {
        updatePendingSyncSource('employees', meta.hasPendingWrites);
        setEmployees(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<Attendance>('attendance', piiFilter, (rows, meta) => {
        updatePendingSyncSource('attendance', meta.hasPendingWrites);
        setAttendance(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<Submission>('submissions', piiFilter, (rows, meta) => {
        updatePendingSyncSource('submissions', meta.hasPendingWrites);
        setSubmissions(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<GradeRecord>('grades', piiFilter, (rows, meta) => {
        updatePendingSyncSource('grades', meta.hasPendingWrites);
        setGrades(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<FinanceRecord>('finance_records', piiFilter, (rows, meta) => {
        updatePendingSyncSource('finance_records', meta.hasPendingWrites);
        setFinanceRecords(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<Admission>('admissions', staffOwnedFilter, (rows, meta) => {
        updatePendingSyncSource('admissions', meta.hasPendingWrites);
        setAdmissions(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<PayrollLeave>('payroll_leaves', staffOwnedFilter, (rows, meta) => {
        updatePendingSyncSource('payroll_leaves', meta.hasPendingWrites);
        setPayrollLeaves(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      subscribeCollectionRealtime<AuditLog>(
        'audit_logs',
        isAdminRole ? schoolFilter : [where('actorUid', '==', userProfile.uid)],
        (rows, meta) => {
          updatePendingSyncSource('audit_logs', meta.hasPendingWrites);
          setAuditLogs(rows.filter((r) => r.schoolId === activeSchoolId));
        }
      ),
      subscribeCollectionRealtime<AlumniRecord>('alumni_records', staffOwnedFilter, (rows, meta) => {
        updatePendingSyncSource('alumni_records', meta.hasPendingWrites);
        setAlumniRecords(rows.filter((r) => r.schoolId === activeSchoolId));
      }),
      onSnapshotsInSync(db, () => {
        if (
          hadPendingWritesRef.current &&
          pendingSourcesRef.current.size === 0 &&
          typeof navigator !== 'undefined' &&
          navigator.onLine
        ) {
          hadPendingWritesRef.current = false;
          notify('success', 'Perubahan offline berhasil tersinkronisasi ke seluruh perangkat.');
        }
      }),
    ];

    return () => {
      pendingSourcesRef.current.clear();
      setPendingSyncCount(0);
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    userProfile?.uid,
    userProfile?.role,
    userProfile?.email,
    userProfile?.status,
    activeSchoolLevel,
    handleChangeBrandTheme,
    updatePendingSyncSource,
    notify,
  ]);

  const refreshHelpFaqs = useCallback(async () => {
    const fresh = await fetchHelpFaqs();
    setHelpFaqs(fresh);
  }, []);

  const effectiveRole =
    userProfile?.role === 'super_admin' || userProfile?.role === 'admin_sekolah'
      ? simulatedRole
      : userProfile?.role || 'siswa';

  const allowedModules = useMemo(() => {
    const customPerm = rolePermissions.find((p) => p.roleId === effectiveRole);
    let list = [...(customPerm?.allowedModules || DEFAULT_ROLE_MODULES[effectiveRole])];
    if (
      (effectiveRole === 'orang_tua' ||
        effectiveRole === 'siswa' ||
        effectiveRole === 'super_admin' ||
        effectiveRole === 'admin_sekolah') &&
      !list.includes('help_center')
    ) {
      list = [...list, 'help_center' as ModuleKey];
    }
    if (DEFAULT_ROLE_MODULES[effectiveRole].includes('alumni') && !list.includes('alumni')) {
      list = [...list, 'alumni' as ModuleKey];
    }
    return list;
  }, [rolePermissions, effectiveRole]);

  const canWrite = useMemo(() => {
    const customPerm = rolePermissions.find((p) => p.roleId === effectiveRole);
    const writeList = customPerm?.canWriteModules || DEFAULT_ROLE_MODULES[effectiveRole];
    if (effectiveRole === 'siswa' || effectiveRole === 'orang_tua') {
      return activeModule === 'elearning' || activeModule === 'communication' || activeModule === 'alumni';
    }
    if (
      (activeModule === 'help_center' || activeModule === 'alumni') &&
      (effectiveRole === 'super_admin' || effectiveRole === 'admin_sekolah')
    ) {
      return true;
    }
    return writeList.includes(activeModule);
  }, [rolePermissions, effectiveRole, activeModule]);

  useEffect(() => {
    if (!allowedModules.includes(activeModule)) {
      setActiveModule(allowedModules[0] || 'dashboard');
    }
  }, [allowedModules, activeModule]);

  const passwordPolicy = useMemo(
    () => (settings ? extractPasswordPolicy(settings) : getCachedPasswordPolicy()),
    [settings]
  );

  useEffect(() => {
    if (settings) {
      saveCachedPasswordPolicy(passwordPolicy);
    }
  }, [settings, passwordPolicy]);

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const passwordExpiration = useMemo(
    () => getPasswordExpirationStatus(userProfile?.passwordUpdatedAt, passwordPolicy),
    [userProfile?.passwordUpdatedAt, passwordPolicy]
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedInitialSchoolData(activeSchoolLevel);
      if (userProfile) {
        await recordAuditLog(userProfile.displayName, userProfile.role, 'SEED', 'Database Sekolah', `Menginisialisasi data awal jenjang ${activeUnit.shortLabel}`);
      }
      notify('success', `Data awal ${activeUnit.appTitle} berhasil dimuat ke Firestore.`);
      await loadAllData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memuat data awal.');
    } finally {
      setSeeding(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    notify('info', 'Anda telah keluar dari sistem.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">Memuat Aplikasi Manajemen Sekolah...</div>
      </div>
    );
  }

  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-brand text-white flex items-center justify-center">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Verifikasi Email Diperlukan</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Demi keamanan data sekolah, Anda harus memverifikasi alamat email <strong>{firebaseUser.email}</strong> sebelum mengakses Aplikasi Manajemen Sekolah.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await firebaseUser.reload();
                  if (auth.currentUser?.emailVerified) {
                    notify('success', 'Email terverifikasi! Memuat ruang kerja...');
                    window.location.reload();
                  } else {
                    notify('info', 'Email belum terverifikasi. Periksa kotak masuk atau folder spam Anda.');
                  }
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal memeriksa status verifikasi.');
                }
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
            >
              Saya Sudah Verifikasi
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await sendEmailVerification(firebaseUser);
                  notify('success', 'Email verifikasi ulang telah dikirim.');
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Gagal mengirim ulang email verifikasi.');
                }
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Kirim Ulang Email
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return (
      <>
        <LoginView
          darkMode={darkMode}
          onToggleDark={toggleDark}
          passwordPolicy={passwordPolicy}
          activeSchoolLevel={activeSchoolLevel}
          onChangeSchoolLevel={handleSwitchSchoolLevel}
        />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
        <OfflineIndicator />
      </>
    );
  }

  if (userProfile.status === 'Nonaktif' && userProfile.email !== BOOTSTRAP_ADMIN_EMAIL) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-red-600 text-white flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Akun Dinonaktifkan</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Status akun Anda saat ini ditandai <strong>Nonaktif</strong> oleh Administrator Sekolah. Hubungi tata usaha atau admin sekolah untuk mengaktifkan kembali akses.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white cursor-pointer"
          >
            Keluar dari Sistem
          </button>
        </div>
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </div>
    );
  }

  const brandingAssets = resolveEffectiveBrandingAssets(activeUnit, settings);

  const allDataBackup = {
    settings, users, rolePermissions, academicYears, classes, subjects, schedules,
    students, employees, attendance, elearningItems, submissions, grades,
    financeRecords, books, bookLoans, inventory, admissions, alumniRecords,
    alumniGroups, alumniPosts, alumniPolls, alumniPollVotes, extracurriculars,
    announcements, payrollLeaves, auditLogs, helpFaqs,
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeModule={activeModule}
        allowedModules={allowedModules}
        activeRole={effectiveRole}
        schoolName={settings?.schoolName || activeUnit.defaultSchoolName}
        npsn={settings?.npsn || activeUnit.defaultNpsn}
        logoUrl={brandingAssets.logoUrl}
        activeSchoolLevel={activeSchoolLevel}
        mobileOpen={mobileOpen}
        onSelectModule={setActiveModule}
        onSwitchSchoolLevel={handleSwitchSchoolLevel}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeModule={activeModule}
          userProfile={userProfile}
          actualRole={userProfile.role}
          simulatedRole={simulatedRole}
          announcements={announcements}
          schoolName={settings?.schoolName || activeUnit.defaultSchoolName}
          logoUrl={brandingAssets.logoUrl}
          darkMode={darkMode}
          onToggleDark={toggleDark}
          onOpenMobile={() => setMobileOpen(true)}
          onChangeSimulatedRole={setSimulatedRole}
          onOpenProfileModal={() => {
            setProfileInitialTab('profile');
            setProfileModalOpen(true);
          }}
          onLogout={handleLogout}
          onNavigateModule={setActiveModule}
        />

        <main className="flex-1 p-4 pb-20 lg:pb-6 sm:p-6 max-w-7xl w-full mx-auto">
          {hasPasswordProvider && (passwordExpiration.expired || passwordExpiration.expiringSoon) && (
            <div
              className={`mb-5 p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                passwordExpiration.expired
                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-sm">
                    {passwordExpiration.expired
                      ? 'Kata Sandi Akun Anda Telah Kedaluwarsa'
                      : `Kata Sandi Akan Kedaluwarsa dalam ${passwordExpiration.daysRemaining} Hari`}
                  </div>
                  <p className="mt-0.5 opacity-90">
                    Sesuai kebijakan keamanan sekolah (batas {passwordPolicy.expirationDays} hari), silakan perbarui kata sandi akun Anda.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileInitialTab('security');
                  setProfileModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-brand hover:bg-brand-hover text-white shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> Perbarui Kata Sandi
              </button>
            </div>
          )}
          {loadingData && students.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-pulse">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
              ))}
            </div>
          ) : (
            <>
              {activeModule === 'dashboard' && (
                <DashboardView
                  activeRole={effectiveRole}
                  userProfile={userProfile}
                  allowedModules={allowedModules}
                  settings={settings}
                  academicYears={academicYears}
                  students={students}
                  employees={employees}
                  classes={classes}
                  attendance={attendance}
                  financeRecords={financeRecords}
                  announcements={announcements}
                  books={books}
                  inventory={inventory}
                  helpFaqs={helpFaqs}
                  onNavigate={setActiveModule}
                  onSeedData={handleSeed}
                  onRefreshHelpFaqs={refreshHelpFaqs}
                  seeding={seeding}
                  brandTheme={brandTheme}
                  notify={notify}
                />
              )}
              {activeModule === 'students' && (
                <StudentsView
                  students={students}
                  classes={classes}
                  settings={settings}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'employees' && (
                <EmployeesView
                  employees={employees}
                  schedules={schedules}
                  attendance={attendance}
                  payrollLeaves={payrollLeaves}
                  settings={settings}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'academics' && (
                <AcademicsView
                  classes={classes}
                  subjects={subjects}
                  schedules={schedules}
                  academicYears={academicYears}
                  students={students}
                  employees={employees}
                  unitConfig={activeUnit}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'attendance' && (
                <AttendanceView
                  attendance={attendance}
                  students={students}
                  employees={employees}
                  classes={classes}
                  subjects={subjects}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'elearning' && (
                <ElearningView
                  items={elearningItems}
                  submissions={submissions}
                  classes={classes}
                  subjects={subjects}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'grades' && (
                <GradesReportView
                  grades={grades}
                  students={students}
                  classes={classes}
                  subjects={subjects}
                  settings={settings}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'finance' && (
                <FinanceView
                  financeRecords={financeRecords}
                  students={students}
                  classes={classes}
                  settings={settings}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'library' && (
                <LibraryView
                  books={books}
                  loans={bookLoans}
                  students={students}
                  settings={settings}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'inventory' && (
                <InventoryView
                  inventory={inventory}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'ppdb' && (
                <PpdbView
                  admissions={admissions}
                  classes={classes}
                  unitConfig={activeUnit}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'alumni' && (
                <AlumniView
                  alumniRecords={alumniRecords}
                  alumniGroups={alumniGroups}
                  alumniPosts={alumniPosts}
                  alumniPolls={alumniPolls}
                  alumniPollVotes={alumniPollVotes}
                  students={students}
                  settings={settings}
                  unitConfig={activeUnit}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'extracurricular' && (
                <ExtracurricularView
                  extracurriculars={extracurriculars}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'communication' && (
                <CommunicationView
                  announcements={announcements}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'reports' && (
                <ReportsCenterView
                  settings={settings}
                  classes={classes}
                  students={students}
                  employees={employees}
                  attendance={attendance}
                  grades={grades}
                  financeRecords={financeRecords}
                  admissions={admissions}
                  books={books}
                  inventory={inventory}
                  auditLogs={auditLogs}
                  notify={notify}
                />
              )}
              {activeModule === 'parent_portal' && (
                <ParentPortalView
                  userProfile={userProfile}
                  settings={settings}
                  students={students}
                  schedules={schedules}
                  attendance={attendance}
                  grades={grades}
                  financeRecords={financeRecords}
                  elearningItems={elearningItems}
                  announcements={announcements}
                  helpFaqs={helpFaqs}
                  allowedModules={allowedModules}
                  onNavigate={setActiveModule}
                  onRefreshHelpFaqs={refreshHelpFaqs}
                  notify={notify}
                />
              )}
              {activeModule === 'help_center' && (
                <HelpCenterView
                  helpFaqs={helpFaqs}
                  activeRole={effectiveRole}
                  userProfile={userProfile}
                  settings={settings}
                  allowedModules={allowedModules}
                  canWrite={canWrite}
                  onNavigate={setActiveModule}
                  onRefresh={loadAllData}
                  notify={notify}
                />
              )}
              {activeModule === 'settings' && (
                <SettingsSecurityView
                  settings={settings}
                  users={users}
                  rolePermissions={rolePermissions}
                  students={students}
                  auditLogs={auditLogs}
                  allDataBackup={allDataBackup}
                  userProfile={userProfile}
                  canWrite={canWrite}
                  onRefresh={loadAllData}
                  onSettingsUpdated={(next) => {
                    setSettings(next);
                    saveCachedPasswordPolicy(extractPasswordPolicy(next));
                  }}
                  notify={notify}
                  brandTheme={brandTheme}
                  onChangeBrandTheme={handleChangeBrandTheme}
                  darkMode={darkMode}
                  onToggleDark={toggleDark}
                  passwordPolicy={passwordPolicy}
                  activeSchoolLevel={activeSchoolLevel}
                  onSwitchSchoolLevel={handleSwitchSchoolLevel}
                />
              )}
            </>
          )}
        </main>
      </div>

      <ProfileModal
        open={profileModalOpen}
        userProfile={userProfile}
        passwordPolicy={passwordPolicy}
        initialTab={profileInitialTab}
        onClose={() => setProfileModalOpen(false)}
        onUpdated={(upd) => setUserProfile((prev) => (prev ? { ...prev, ...upd } : prev))}
        notify={notify}
      />
      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      <MobileBottomNav
        activeModule={activeModule}
        allowedModules={allowedModules}
        onSelectModule={setActiveModule}
        onOpenSidebar={() => setMobileOpen(true)}
      />
      <OfflineIndicator pendingSyncCount={pendingSyncCount} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EduSmartShell />
    </ErrorBoundary>
  );
}

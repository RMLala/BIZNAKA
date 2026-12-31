import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Database,
  Download,
  Fingerprint,
  HardDrive,
  History,
  Info,
  Lock,
  Mail,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AppTheme,
  BiznakaState,
  BusinessActivity,
  CloudConfigStatus,
  CloudFileMeta,
  CloudQuotaInfo,
  LicenseSession,
  SecurityConfig,
  ShopSettings,
} from '../types/biznaka';
import { MERCHANT_AVATAR_URL } from '../data/seed';
import { THEME_OPTIONS, formatBytes, formatDateTime, getThemeOptionCopy } from '../lib/format';
import { useI18n } from '../lib/i18n';
import {
  checkGitHubReleaseUpdate,
  DEFAULT_GITHUB_REPO,
  isNativeAndroidApp,
  type AppUpdateCheckResult,
} from '../lib/updater';
import { compressAvatarImage } from '../lib/image';
import {
  hashPin,
  isPlatformBiometricAvailable,
  registerBiometric,
  saveSecurityConfig,
} from '../lib/security';
import {
  activateAppForgeLicense,
  buildLightSnapshotForD1,
  checkWorkerHealth,
  downloadBackupFromR2,
  fetchCloudConfigStatus,
  fetchCloudQuota,
  getLicenseExpiryInfo,
  listCloudFiles,
  loadLicenseSession,
  normalizeState,
  pullSnapshotFromCloud,
  pushSnapshotToCloud,
  runWithValidCloudToken,
  saveLicenseSession,
  startAppForgeTrial,
  uploadBackupToR2,
  verifyCloudLicense,
} from '../lib/storage';
import {
  APP_BUILD_DATE,
  APP_COPYRIGHT_YEAR,
  APP_NAME,
  APP_OWNER,
  APP_SUPPORT_EMAIL,
  APP_VERSION,
  APP_VERSION_LABEL,
  VERSION_HISTORY,
} from '../lib/version';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsCloudViewProps {
  state: BiznakaState;
  securityConfig: SecurityConfig;
  licenseSession?: LicenseSession;
  onSecurityConfigChange: (next: SecurityConfig) => void;
  onLockNow: () => void;
  onUpdateSettings: (next: ShopSettings) => void;
  onImportState: (next: BiznakaState) => void;
  onLoadDemoData: () => void;
  onClearAllData: (options: { resetCatalogConfig: boolean }) => void;
  onLicenseSessionChange?: (next: LicenseSession) => void;
  onNotify: (msg: string) => void;
}

const R2_BACKUP_FILE_ID = 'biznaka-full-backup';

export function SettingsCloudView({
  state,
  securityConfig,
  licenseSession,
  onSecurityConfigChange,
  onLockNow,
  onUpdateSettings,
  onImportState,
  onLoadDemoData,
  onClearAllData,
  onLicenseSessionChange,
  onNotify,
}: SettingsCloudViewProps) {
  const { t, lang, pick } = useI18n();
  const [form, setForm] = useState<ShopSettings>(state.settings);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<AppUpdateCheckResult | null>(null);
  const [showUpdateDetails, setShowUpdateDetails] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);

  // Cloud & License state
  const [cloudStatus, setCloudStatus] = useState<CloudConfigStatus | null>(null);
  const [session, setSession] = useState<LicenseSession>(() => licenseSession || loadLicenseSession());
  const [licenseCode, setLicenseCode] = useState('');
  const [workerOk, setWorkerOk] = useState<boolean | null>(null);
  const [quota, setQuota] = useState<CloudQuotaInfo | null>(null);
  const [r2Files, setR2Files] = useState<CloudFileMeta[]>([]);
  const [useLightD1, setUseLightD1] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictRemoteRevision, setConflictRemoteRevision] = useState<number | null>(null);

  useEffect(() => {
    if (licenseSession) {
      setSession(licenseSession);
    }
  }, [licenseSession]);

  // Backup restore preview
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    source: string;
    state: BiznakaState;
    sizeLabel: string;
  } | null>(null);

  // Security UI state
  const [bioAvailable, setBioAvailable] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinFeedback, setPinFeedback] = useState<string | null>(null);

  // Demo / Clear data modals
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearCatalogConfig, setClearCatalogConfig] = useState(false);

  useEffect(() => {
    setForm(state.settings);
  }, [state.settings]);

  useEffect(() => {
    isPlatformBiometricAvailable().then(setBioAvailable);
    let active = true;
    fetchCloudConfigStatus().then((res) => {
      if (active) setCloudStatus(res);
    });
    checkWorkerHealth()
      .then((h) => {
        if (active) setWorkerOk(Boolean(h.ok));
      })
      .catch(() => {
        if (active) setWorkerOk(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const fullSnapshotBytes = useMemo(() => {
    try {
      return new Blob([JSON.stringify(state)]).size;
    } catch {
      return 0;
    }
  }, [state]);

  const lightSnapshotBytes = useMemo(() => {
    try {
      return new Blob([JSON.stringify(buildLightSnapshotForD1(state))]).size;
    } catch {
      return 0;
    }
  }, [state]);

  const inlineImagesCount = useMemo(() => {
    const prodImgs = state.products.filter((p) => p.imageUrl?.startsWith('data:')).length;
    const ownerImg = state.settings.ownerAvatarUrl?.startsWith('data:') ? 1 : 0;
    return prodImgs + ownerImg;
  }, [state.products, state.settings.ownerAvatarUrl]);

  const isLocalNewerThanCloud = useMemo(() => {
    if (!session.lastCloudSyncAt) return true;
    return new Date(state.updatedAt).getTime() > new Date(session.lastCloudSyncAt).getTime() + 1000;
  }, [state.updatedAt, session.lastCloudSyncAt]);

  const persistSession = (next: LicenseSession) => {
    setSession(next);
    saveLicenseSession(next);
    onLicenseSessionChange?.(next);
  };

  // --- Owner avatar upload ---
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    try {
      const res = await compressAvatarImage(file, 256);
      const nextSettings: ShopSettings = {
        ...form,
        ownerAvatarUrl: res.dataUrl,
        ownerAvatarSizeKb: res.compressedKb,
      };
      setForm(nextSettings);
      onUpdateSettings(nextSettings);
      onNotify(`Photo propriétaire compressée : ${res.originalKb} Ko → ${res.compressedKb} Ko.`);
    } catch {
      onNotify('Impossible de compresser cette image.');
    } finally {
      setAvatarBusy(false);
      e.target.value = '';
    }
  };

  const handleResetAvatar = () => {
    const nextSettings: ShopSettings = {
      ...form,
      ownerAvatarUrl: undefined,
      ownerAvatarSizeKb: undefined,
    };
    setForm(nextSettings);
    onUpdateSettings(nextSettings);
    onNotify('Photo propriétaire réinitialisée.');
  };

  const handleSelectLanguage = (language: AppLanguage) => {
    const nextSettings: ShopSettings = { ...form, language };
    setForm(nextSettings);
    onUpdateSettings(nextSettings);
    onNotify(language === 'mg' ? 'Fiteny Malagasy navitrika.' : 'Langue française activée.');
  };

  const handleSelectActivity = (businessActivity: BusinessActivity) => {
    const nextSettings: ShopSettings = { ...form, businessActivity };
    setForm(nextSettings);
    onUpdateSettings(nextSettings);
    onNotify(
      businessActivity === 'biens'
        ? 'Mode activité : biens physiques.'
        : businessActivity === 'services'
          ? 'Mode activité : services / prestations.'
          : 'Mode activité : biens physiques et services.',
    );
  };

  const handleToggleAutoBackup = (enabled: boolean) => {
    const nextSettings: ShopSettings = { ...form, autoBackupOnOpen: enabled };
    setForm(nextSettings);
    onUpdateSettings(nextSettings);
    onNotify(
      enabled
        ? pick(
            'Sauvegarde automatique à l’ouverture activée.',
            'Nalefa ny fitahirizana ho azy rehefa misokatra.',
          )
        : pick(
            'Sauvegarde automatique à l’ouverture désactivée.',
            'Najanona ny fitahirizana ho azy rehefa misokatra.',
          ),
    );
  };

  const handleCheckUpdates = async () => {
    setUpdateChecking(true);
    setUpdateResult(null);
    setShowUpdateDetails(false);
    try {
      const res = await checkGitHubReleaseUpdate(DEFAULT_GITHUB_REPO);
      setUpdateResult(res);
      if ('serviceWorker' in navigator && !isNativeAndroidApp()) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
    } finally {
      setUpdateChecking(false);
    }
  };

  // --- Theme immediate preview + persist ---
  const handleSelectTheme = (theme: AppTheme) => {
    const nextSettings: ShopSettings = { ...form, theme };
    setForm(nextSettings);
    onUpdateSettings(nextSettings);
    const label = THEME_OPTIONS.find((item) => item.id === theme)?.label || theme;
    onNotify(pick(`Thème « ${label} » activé.`, `Endrika « ${label} » ampiasaina.`));
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...form,
      defaultCnyRate: Math.max(1, Number(form.defaultCnyRate) || 640),
      defaultUsdRate: Math.max(1, Number(form.defaultUsdRate) || 4650),
    });
    onNotify('Paramètres de la boutique enregistrés.');
  };

  // --- Security PIN & Biometrics ---
  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinFeedback(null);
    if (!/^\d{4}$/.test(pinDraft)) {
      setPinFeedback('Le code PIN doit contenir exactement 4 chiffres.');
      return;
    }
    if (pinDraft !== pinConfirm) {
      setPinFeedback('Les deux codes PIN ne correspondent pas.');
      return;
    }
    const { hash, salt } = await hashPin(pinDraft);
    const updated: SecurityConfig = {
      ...securityConfig,
      pinHash: hash,
      pinSalt: salt,
      dismissedSetup: false,
      failedAttempts: 0,
      lockedUntil: undefined,
    };
    saveSecurityConfig(updated);
    onSecurityConfigChange(updated);
    setPinDraft('');
    setPinConfirm('');
    setPinFeedback('Code PIN à 4 chiffres enregistré (SHA-256 salé).');
    onNotify('Protection par code PIN activée.');
  };

  const handleRemovePin = () => {
    const updated: SecurityConfig = {
      ...securityConfig,
      pinHash: undefined,
      pinSalt: undefined,
      biometricEnabled: false,
      biometricCredentialId: undefined,
      failedAttempts: 0,
      lockedUntil: undefined,
      dismissedSetup: true,
    };
    saveSecurityConfig(updated);
    onSecurityConfigChange(updated);
    setPinFeedback('Protection PIN et biométrie désactivée.');
    onNotify('Verrouillage désactivé.');
  };

  const handleToggleBiometric = async () => {
    setPinFeedback(null);
    if (securityConfig.biometricEnabled) {
      const updated: SecurityConfig = {
        ...securityConfig,
        biometricEnabled: false,
        biometricCredentialId: undefined,
      };
      saveSecurityConfig(updated);
      onSecurityConfigChange(updated);
      onNotify('Déverrouillage biométrique désactivé.');
      return;
    }
    const credId = await registerBiometric(form.ownerName || form.shopName);
    if (!credId) {
      setPinFeedback('Biométrie non disponible ou refusée par le navigateur.');
      return;
    }
    const updated: SecurityConfig = {
      ...securityConfig,
      biometricEnabled: true,
      biometricCredentialId: credId,
    };
    saveSecurityConfig(updated);
    onSecurityConfigChange(updated);
    setPinFeedback('Empreinte / Face ID enregistré avec succès.');
    onNotify('Biométrie activée.');
  };

  const handleAutoLockChange = (minutes: number) => {
    const updated: SecurityConfig = { ...securityConfig, autoLockMinutes: minutes };
    saveSecurityConfig(updated);
    onSecurityConfigChange(updated);
    onNotify(
      minutes === 0
        ? 'Verrouillage automatique désactivé.'
        : `Verrouillage automatique réglé sur ${minutes} min.`,
    );
  };

  // --- Downloads / Local Backup ---
  const handleExportBackup = () => {
    const stamp = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const fileName = `biznaka-premium-backup-${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.json`;
    const payload = JSON.stringify(
      {
        app: APP_NAME,
        version: APP_VERSION,
        exportedAt: stamp.toISOString(),
        data: state,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    const exportedIso = stamp.toISOString();
    persistSession({ ...session, lastLocalBackupAt: exportedIso });
    const nextSettings: ShopSettings = { ...form, lastExportedAt: exportedIso };
    setForm(nextSettings);
    onUpdateSettings(nextSettings);
    onNotify(`Sauvegarde complète enregistrée dans Téléchargements (${fileName}).`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result)) as { data?: Partial<BiznakaState> } & Partial<BiznakaState>;
        const candidate = raw.data && Array.isArray(raw.data.orders) ? raw.data : raw;
        if (!Array.isArray(candidate.products) || !Array.isArray(candidate.orders)) {
          onNotify('Fichier JSON invalide ou incompatible.');
          return;
        }
        setPendingRestore({
          source: file.name,
          state: normalizeState(candidate),
          sizeLabel: formatBytes(file.size),
        });
      } catch {
        onNotify('Impossible de lire ce fichier de sauvegarde.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // --- Cloud License, D1 & R2 ---
  const handleStartTrial = async () => {
    setActionBusy('trial');
    setActionMessage(null);
    try {
      const res = await startAppForgeTrial(session.installationId);
      if (res.ok && res.token) {
        persistSession({
          ...session,
          token: res.token,
          cloudToken: res.cloudAccess?.token || '',
          cloudExpiresAt: res.cloudAccess?.expiresAt,
          cloudEnabled: res.cloudAccess?.enabled ?? Boolean(res.cloudAccess?.token),
          kind: 'trial',
          expiresAt: res.expiresAt,
          expired: false,
          revoked: false,
          lastVerifiedAt: new Date().toISOString(),
        });
      }
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de l’activation de l’essai 168 h.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseCode.trim()) return;
    setActionBusy('activate');
    setActionMessage(null);
    try {
      const res = await activateAppForgeLicense(session.installationId, licenseCode.trim());
      if (res.ok && res.token) {
        persistSession({
          ...session,
          token: res.token,
          cloudToken: res.cloudAccess?.token || '',
          cloudExpiresAt: res.cloudAccess?.expiresAt,
          cloudEnabled: res.cloudAccess?.enabled ?? Boolean(res.cloudAccess?.token),
          kind: 'license',
          licenseMode: res.licenseMode,
          expiresAt: res.expiresAt,
          expired: false,
          revoked: false,
          lastVerifiedAt: new Date().toISOString(),
        });
        setLicenseCode('');
      }
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de l’activation de la licence.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleVerifyLicense = async () => {
    setActionBusy('verify');
    setActionMessage(null);
    try {
      const res = await verifyCloudLicense(session.installationId, session.token);
      if (res.valid) {
        persistSession({
          ...session,
          kind: res.kind || session.kind,
          licenseMode: res.licenseMode || session.licenseMode,
          expiresAt: res.expiresAt || session.expiresAt,
          cloudEnabled: res.cloudEnabled,
          expired: false,
          revoked: false,
          lastVerifiedAt: new Date().toISOString(),
        });
      } else if (res.expired || res.revoked || res.invalid) {
        persistSession({
          ...session,
          token: '',
          cloudToken: '',
          cloudExpiresAt: undefined,
          expired: Boolean(res.expired),
          revoked: Boolean(res.revoked || res.invalid),
          lastVerifiedAt: new Date().toISOString(),
        });
      }
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de la vérification serveur.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleRefreshQuotaAndFiles = async () => {
    setActionBusy('quota');
    setActionMessage(null);
    try {
      const wrapped = await runWithValidCloudToken(session, async (token) => {
        const [qRes, fRes] = await Promise.all([fetchCloudQuota(token), listCloudFiles(token)]);
        return {
          unauthorized: Boolean(qRes.unauthorized || fRes.unauthorized),
          qRes,
          fRes,
          message: qRes.message || fRes.message,
        };
      });
      if (wrapped.session !== session) {
        persistSession(wrapped.session);
      }
      if (!wrapped.result) {
        setActionMessage(wrapped.authError || 'Accès Cloud indisponible.');
        return;
      }
      const { qRes, fRes } = wrapped.result;
      setQuota(qRes);
      if (fRes.ok) {
        setR2Files(fRes.items || []);
      }
      if (!qRes.ok) {
        setActionMessage(qRes.message || 'Impossible de récupérer le quota Cloudflare.');
      } else {
        setActionMessage('Quotas Cloudflare D1 & R2 actualisés.');
      }
    } catch {
      setActionMessage('Erreur réseau lors de la lecture des quotas.');
    } finally {
      setActionBusy(null);
    }
  };

  const handlePushCloud = async (forceRevision?: number) => {
    setActionBusy('push');
    setActionMessage(null);
    setConflictOpen(false);
    setConflictRemoteRevision(null);
    try {
      const payload = useLightD1 ? buildLightSnapshotForD1(state) : state;
      const expected = typeof forceRevision === 'number' ? forceRevision : session.revision;
      const wrapped = await runWithValidCloudToken(session, (token) =>
        pushSnapshotToCloud(payload, token, expected),
      );
      const latestSession = wrapped.session;
      if (latestSession !== session) {
        persistSession(latestSession);
      }
      if (!wrapped.result) {
        setActionMessage(wrapped.authError || 'Accès Cloud indisponible.');
        return;
      }
      const res = wrapped.result;
      if (res.conflict) {
        setConflictRemoteRevision(typeof res.revision === 'number' ? res.revision : null);
        setConflictOpen(true);
        setActionMessage(res.message);
        return;
      }
      if (res.synced && typeof res.revision === 'number') {
        persistSession({
          ...latestSession,
          revision: res.revision,
          lastCloudSyncAt: res.syncedAt || new Date().toISOString(),
        });
      }
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de l’envoi vers Cloudflare D1.');
    } finally {
      setActionBusy(null);
    }
  };

  const handlePullCloud = async () => {
    setActionBusy('pull');
    setActionMessage(null);
    setConflictOpen(false);
    setConflictRemoteRevision(null);
    try {
      const wrapped = await runWithValidCloudToken(session, (token) =>
        pullSnapshotFromCloud(token),
      );
      const latestSession = wrapped.session;
      if (latestSession !== session) {
        persistSession(latestSession);
      }
      if (!wrapped.result) {
        setActionMessage(wrapped.authError || 'Accès Cloud indisponible.');
        return;
      }
      const res = wrapped.result;
      if (typeof res.revision === 'number') {
        persistSession({
          ...latestSession,
          revision: res.revision,
          lastCloudSyncAt: res.syncedAt || new Date().toISOString(),
        });
      }
      if (res.snapshot && Array.isArray(res.snapshot.orders)) {
        setPendingRestore({
          source: `Cloudflare D1 (rév. ${res.revision ?? latestSession.revision})`,
          state: normalizeState(res.snapshot),
          sizeLabel: formatBytes(new Blob([JSON.stringify(res.snapshot)]).size),
        });
      }
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de la récupération Cloudflare D1.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleBackupToR2 = async () => {
    setActionBusy('r2-put');
    setActionMessage(null);
    try {
      const wrapped = await runWithValidCloudToken(session, (token) =>
        uploadBackupToR2(state, token, R2_BACKUP_FILE_ID, session.backupRevision || 0),
      );
      const latestSession = wrapped.session;
      if (latestSession !== session) {
        persistSession(latestSession);
      }
      if (!wrapped.result) {
        setActionMessage(wrapped.authError || 'Accès R2 indisponible.');
        return;
      }
      const res = wrapped.result;
      if (res.ok) {
        const nextSess: LicenseSession = {
          ...latestSession,
          backupRevision: res.revision ?? (latestSession.backupRevision || 0) + 1,
          lastCloudSyncAt: res.updatedAt || new Date().toISOString(),
        };
        persistSession(nextSess);
        setActionMessage(
          `Archive complète envoyée sur Cloudflare R2 (${formatBytes(res.sizeBytes)} · rév. ${res.revision}).`,
        );
        const [qRes, fRes] = await Promise.all([
          fetchCloudQuota(nextSess.cloudToken),
          listCloudFiles(nextSess.cloudToken),
        ]);
        setQuota(qRes);
        if (fRes.ok) setR2Files(fRes.items || []);
      } else {
        setActionMessage(res.message || 'Échec de l’envoi sur Cloudflare R2.');
      }
    } catch {
      setActionMessage('Erreur réseau lors de l’envoi vers Cloudflare R2.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleRestoreFromR2 = async (fileId: string) => {
    setActionBusy('r2-get');
    setActionMessage(null);
    try {
      const wrapped = await runWithValidCloudToken(session, (token) =>
        downloadBackupFromR2(token, fileId),
      );
      if (wrapped.session !== session) {
        persistSession(wrapped.session);
      }
      if (!wrapped.result) {
        setActionMessage(wrapped.authError || 'Accès R2 indisponible.');
        return;
      }
      const res = wrapped.result;
      if (!res.ok || !res.snapshot) {
        setActionMessage(res.message || 'Impossible de télécharger cette archive R2.');
        return;
      }
      setPendingRestore({
        source: `Cloudflare R2 · ${fileId} (rév. ${res.revision ?? 0})`,
        state: res.snapshot,
        sizeLabel: formatBytes(res.sizeBytes),
      });
    } catch {
      setActionMessage('Erreur lors de la récupération de l’archive R2.');
    } finally {
      setActionBusy(null);
    }
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    onImportState(pendingRestore.state);
    persistSession({ ...session, lastCloudSyncAt: new Date().toISOString() });
    onNotify(`Données restaurées depuis ${pendingRestore.source}.`);
    setPendingRestore(null);
  };

  const displayAvatar = form.ownerAvatarUrl || MERCHANT_AVATAR_URL;
  const activeTheme: AppTheme = form.theme || 'emerald';
  const expiryInfo = getLicenseExpiryInfo(session, 7);

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {pick('Paramètres, sécurité & Cloudflare', 'Fandrindrana, fiarovana & Cloudflare')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {pick(
              'Profil propriétaire, thèmes premium, verrouillage PIN/biométrie, licence & sauvegardes Cloudflare D1/R2.',
              'Mombamomba ny tompony, endrika, kaody PIN/biométrie, licence & fitahirizana Cloudflare D1/R2.',
            )}
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
          {APP_NAME} v{APP_VERSION}
        </span>
      </div>

      {/* Row 0: Language & Business Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t('lang_label')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'mg'
                ? 'Fiteny hampiasaina ao amin’ny fampiharana (voatazona ny teny ara-teknika toy ny Cloudflare, MVola, CSV, JSON).'
                : 'Langue d’affichage de l’interface (les termes techniques comme Cloudflare, MVola, CSV, JSON restent inchangés).'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {([
              { id: 'fr' as AppLanguage, label: 'Français', sub: 'Langue par défaut' },
              { id: 'mg' as AppLanguage, label: 'Malagasy', sub: 'Fiteny malagasy' },
            ]).map((item) => {
              const selected = (form.language || 'fr') === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectLanguage(item.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    selected
                      ? 'border-[#0F4C3A] ring-2 ring-[#0F4C3A]/15 bg-[#ECF4F1]/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{item.sub}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t('activity_title')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {pick(
                'Adapte le catalogue et les commandes aux biens physiques (import Chine / locaux), aux services, ou aux deux.',
                'Mampifanaraka ny vokatra sy baiko amin’ny entana (Sina / eto an-toerana), serivisy, na izy roa miaraka.',
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {([
              {
                id: 'biens' as BusinessActivity,
                label: t('activity_biens'),
                sub: pick('Stock, Chine & local', 'Tahiry, Sina & an-toerana'),
              },
              {
                id: 'services' as BusinessActivity,
                label: t('activity_services'),
                sub: pick('Sans stock ni fret', 'Tsy misy tahiry na cargo'),
              },
              {
                id: 'mixte' as BusinessActivity,
                label: t('activity_mixte'),
                sub: pick('Les deux ensemble', 'Izy roa miaraka'),
              },
            ]).map((item) => {
              const selected = (form.businessActivity || 'mixte') === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectActivity(item.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    selected
                      ? 'border-[#0F4C3A] ring-2 ring-[#0F4C3A]/15 bg-[#ECF4F1]/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">{item.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{item.sub}</p>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 1: Theme selector */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-[#0F4C3A]" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t('settings_theme_title')}</h2>
            <p className="text-xs text-slate-500">
              {pick(
                'Application immédiate sur tous les modules, graphiques et l’écran de verrouillage.',
                'Miova avy hatrany amin’ny efijery sy tabilao ary hidin-efijery rehetra.',
              )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {THEME_OPTIONS.map((themeOpt) => {
            const selected = activeTheme === themeOpt.id;
            const copy = getThemeOptionCopy(themeOpt.id, lang);
            return (
              <button
                key={themeOpt.id}
                type="button"
                onClick={() => handleSelectTheme(themeOpt.id)}
                className={`p-4 rounded-xl border text-left transition-all flex flex-col gap-3 ${
                  selected
                    ? 'border-[#0F4C3A] ring-2 ring-[#0F4C3A]/15 bg-[#ECF4F1]/40'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center -space-x-1.5">
                    {themeOpt.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-5 h-5 rounded-full border-2 border-white shadow-sm"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {selected && <Check className="w-4 h-4 text-[#0F4C3A]" />}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{copy.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{copy.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Shop profile + Owner photo + Security */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
          >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-semibold text-slate-900">
                {t('settings_profile_title')}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {pick(
                  'Utilisé sur l’écran de verrouillage, le menu, les messages clients et les reçus.',
                  'Ampiasaina amin’ny hidin-efijery, menu, hafatra ho an’ny mpanjifa ary taratasy fandraisam-bola.',
                )}
              </p>
            </div>

            {/* Compressed owner avatar uploader */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <img
                src={displayAvatar}
                alt={form.ownerName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-sm font-medium text-slate-900">
                  {pick('Photo du propriétaire (compressée auto)', 'Sarin’ny tompony (akelezina ho azy)')}
                </p>
                <p className="text-xs text-slate-500">
                  {form.ownerAvatarUrl
                    ? pick(
                        `Photo personnalisée · ~${form.ownerAvatarSizeKb || 14} Ko (carré 256×256 JPEG)`,
                        `Sary manokana · ~${form.ownerAvatarSizeKb || 14} Ko (efamira 256×256 JPEG)`,
                      )
                    : pick(
                        'Portrait par défaut. Importez votre photo : compression automatique (~10–20 Ko).',
                        'Sary tsotra. Ampidiro ny sarinao : akelezina ho azy (~10–20 Ko).',
                      )}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {avatarBusy ? pick('Compression...', 'Manakely...') : pick('Changer la photo', 'Hanova ny sary')}
                  </button>
                  {form.ownerAvatarUrl && (
                    <button
                      type="button"
                      onClick={handleResetAvatar}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {pick('Réinitialiser', 'Avereno')}
                    </button>
                  )}
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Nom de la boutique', 'Anaran’ny tranobarotra')}</span>
                <input
                  type="text"
                  value={form.shopName}
                  onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Responsable', 'Tompon’andraikitra')}</span>
                <input
                  type="text"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Téléphone principal', 'Finday voalohany')}</span>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Ville', 'Tanàna')}</span>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">
                  {pick('Adresse physique / point de retrait', 'Adiresy / toerana fakana entana')}
                </span>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Numéro MVola', 'Laharana MVola')}</span>
                <input
                  type="text"
                  value={form.mvolaNumber}
                  onChange={(e) => setForm({ ...form, mvolaNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Orange Money</span>
                <input
                  type="text"
                  value={form.orangeMoneyNumber}
                  onChange={(e) => setForm({ ...form, orangeMoneyNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Airtel Money</span>
                <input
                  type="text"
                  value={form.airtelMoneyNumber}
                  onChange={(e) => setForm({ ...form, airtelMoneyNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Compte bancaire', 'Kaonty banky')}</span>
                <input
                  type="text"
                  value={form.bankAccount}
                  onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Taux 1 CNY → Ar', 'Sanda 1 CNY → Ar')}</span>
                <input
                  type="number"
                  min={1}
                  value={form.defaultCnyRate}
                  onChange={(e) =>
                    setForm({ ...form, defaultCnyRate: Number(e.target.value) || 640 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">{pick('Taux 1 USD → Ar', 'Sanda 1 USD → Ar')}</span>
                <input
                  type="number"
                  min={1}
                  value={form.defaultUsdRate}
                  onChange={(e) =>
                    setForm({ ...form, defaultUsdRate: Number(e.target.value) || 4650 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">
                {pick('Pied de reçu / politique d’échange', 'Tenin’ny rosia / fepetra fanakalozana')}
              </span>
              <input
                type="text"
                value={form.receiptFooter}
                onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                className="py-2 px-5 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap"
              >
                {pick('Enregistrer la boutique', 'Tehirizo ny tranobarotra')}
              </button>
            </div>
          </form>

          {/* Security PIN 4 digits + Biometrics */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-2.5">
                <Lock className="w-5 h-5 text-[#0F4C3A] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {t('settings_security_title')}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {pick(
                      'Stocké localement via empreinte SHA-256 salée avec blocage anti-essai (5 essais → 30 s).',
                      'Voatahiry eto an-toerana amin’ny SHA-256 miaraka amin’ny fiarovana (fanandramana 5 → 30 s).',
                    )}
                  </p>
                </div>
              </div>
              {securityConfig.pinHash && (
                <button
                  type="button"
                  onClick={onLockNow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 text-xs font-medium text-slate-800 rounded-lg hover:bg-slate-50"
                >
                  <Lock className="w-3.5 h-3.5 text-[#0F4C3A]" />
                  {pick('Verrouiller maintenant', 'Hidio izao')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <form onSubmit={handleSavePin} className="space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  {securityConfig.pinHash
                    ? pick('Modifier le code PIN', 'Hanova kaody PIN')
                    : pick('Créer un code PIN (4 chiffres)', 'Mamorona kaody PIN (isa 4)')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder={pick('Nouveau PIN', 'PIN vaovao')}
                    className="px-3 py-2 text-sm font-mono text-center tracking-[0.3em] border border-slate-200 rounded-lg"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder={pick('Confirmer', 'Hamafiso')}
                    className="px-3 py-2 text-sm font-mono text-center tracking-[0.3em] border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                  >
                    {securityConfig.pinHash
                      ? pick('Mettre à jour PIN', 'Havaozy ny PIN')
                      : pick('Activer PIN', 'Alefaso ny PIN')}
                  </button>
                  {securityConfig.pinHash && (
                    <button
                      type="button"
                      onClick={handleRemovePin}
                      className="px-3 py-2 text-xs font-medium text-rose-700 hover:underline"
                    >
                      {pick('Désactiver verrouillage', 'Esory ny hidin-efijery')}
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-800">
                    {pick('Verrouillage automatique', 'Fihidiana mandeha ho azy')}
                  </span>
                  <select
                    value={securityConfig.autoLockMinutes}
                    onChange={(e) => handleAutoLockChange(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value={0}>{pick('Désactivé (manuel uniquement)', 'Tsy mandeha (tanana ihany)')}</option>
                    <option value={1}>{pick('Après 1 minute d’inactivité', 'Rehefa tsy miasa 1 minitra')}</option>
                    <option value={5}>{pick('Après 5 minutes d’inactivité', 'Rehefa tsy miasa 5 minitra')}</option>
                    <option value={15}>{pick('Après 15 minutes d’inactivité', 'Rehefa tsy miasa 15 minitra')}</option>
                    <option value={30}>{pick('Après 30 minutes d’inactivité', 'Rehefa tsy miasa 30 minitra')}</option>
                  </select>
                </label>

                <button
                  type="button"
                  disabled={!bioAvailable && !securityConfig.biometricEnabled}
                  onClick={handleToggleBiometric}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Fingerprint className="w-4 h-4 text-[#0F4C3A]" />
                  {securityConfig.biometricEnabled
                    ? pick('Désactiver empreinte / Face ID', 'Atsaharo ny dian-tanana / Face ID')
                    : bioAvailable
                      ? pick('Activer empreinte / Face ID', 'Alefaso ny dian-tanana / Face ID')
                      : pick('Biométrie non configurée sur cet appareil', 'Tsy mbola voarindra amin’ity fitaovana ity ny biométrie')}
                </button>
              </div>
            </div>

            {pinFeedback && (
              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                {pinFeedback}
              </p>
            )}
          </section>

          {/* Version info */}
          <section className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">{pick('Version de l’application', 'Dikan’ny fampiharana')}</span>
            <span className="font-mono text-xs font-semibold text-[#0F4C3A]">
              {APP_VERSION_LABEL}
            </span>
          </section>
        </div>

        {/* Right column: Cloud vs Local + R2 + Downloads + PWA */}
        <div className="lg:col-span-5 space-y-6">
          {/* Cloud vs Local status comparison */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-[#0F4C3A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {pick('Cloud vs Copie locale', 'Cloud vs Tahiry eto an-toerana')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {pick(
                    'Vérifiez l’écart entre votre appareil et votre stockage Cloudflare.',
                    'Jereo ny fahasamihafana amin’ny fitaovanao sy ny tahiry Cloudflare.',
                  )}
                </p>
              </div>
            </div>
            <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('Dernière modif. locale', 'Fanovana farany eto')}</span>
                <span className="font-mono text-slate-900">{formatDateTime(state.updatedAt)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('Dernière synchro Cloud', 'Synchro Cloud farany')}</span>
                <span className="font-mono text-slate-900">
                  {session.lastCloudSyncAt ? formatDateTime(session.lastCloudSyncAt) : pick('Jamais', 'Tsy mbola')}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('Dernier backup Téléchargements', 'Backup farany tao amin’ny Téléchargements')}</span>
                <span className="font-mono text-slate-900">
                  {session.lastLocalBackupAt ? formatDateTime(session.lastLocalBackupAt) : pick('Jamais', 'Tsy mbola')}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('État', 'Toe-javatra')}</span>
                <span
                  className={`font-medium ${
                    isLocalNewerThanCloud ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {isLocalNewerThanCloud
                    ? pick('Modifications locales non envoyées', 'Misy fanovana eto mbola tsy nalefa')
                    : pick('Aligné avec le Cloud', 'Mifanaraka amin’ny Cloud')}
                </span>
              </div>
            </div>
          </section>

          {/* Cloudflare AppForge V3 (D1 + R2) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Cloud className="w-5 h-5 text-[#0F4C3A] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Cloudflare D1 ({pick('base de données', 'angona')}) & R2 ({pick('fichiers & photos', 'rakitra & sary')})
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    {pick(
                      'D1 synchronise vos données de gestion (commandes, clients, stock). R2 est activé pour vos sauvegardes complètes avec photos.',
                      'D1 no mandrindra ny angona (baiko, mpanjifa, tahiry). R2 no mitahiry ny rakitra feno misy sary.',
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">Worker API</span>
                <span className="font-medium text-slate-900">
                  {workerOk === null
                    ? pick('Vérification...', 'Manamarina...')
                    : workerOk
                      ? pick('En ligne', 'Mandeha')
                      : pick('Injoignable', 'Tsy tratra')}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">Product ID</span>
                <span className="font-mono text-slate-900">
                  {cloudStatus?.productId || 'BIZNAKA'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('Statut licence', 'Satan’ny licence')}</span>
                <span className={session.token ? 'font-medium text-emerald-700' : 'text-amber-700 font-medium'}>
                  {session.token
                    ? session.kind === 'trial'
                      ? pick('Essai 168 h actif', 'Andrana 168 h mavitrika')
                      : `${pick('Licence', 'Licence')} (${session.licenseMode || 'individual'})`
                    : session.revoked
                      ? pick('Révoquée / suspendue', 'Nofoanana / nahantona')
                      : session.expired
                        ? pick('Expirée (lecture seule)', 'Tapitra (fijerena ihany)')
                        : pick('Non activée', 'Tsy mbola navitrika')}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  {pick('Expiration licence', 'Daty fahataperan’ny licence')}
                </span>
                <span className="text-right font-mono">
                  {!session.token && !expiryInfo.isExpired ? (
                    <span className="text-slate-400">—</span>
                  ) : expiryInfo.isPerpetual ? (
                    <span className="font-sans font-medium text-emerald-700">
                      {pick('Sans limite (Illimitée)', 'Tsy misy fe-potoana (Tsy voafetra)')}
                    </span>
                  ) : expiryInfo.expiresAt ? (
                    <span
                      className={
                        expiryInfo.isExpired || (expiryInfo.daysRemaining ?? 99) <= 2
                          ? 'text-rose-700 font-semibold'
                          : expiryInfo.isExpiringSoon
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-900'
                      }
                    >
                      {formatDateTime(expiryInfo.expiresAt)}
                      {!expiryInfo.isExpired && expiryInfo.daysRemaining !== null && (
                        <span className="ml-1.5 text-[11px]">
                          (
                          {(expiryInfo.hoursRemaining ?? 0) <= 48
                            ? pick(`${expiryInfo.hoursRemaining}h restantes`, `${expiryInfo.hoursRemaining} ora sisa`)
                            : pick(`${expiryInfo.daysRemaining}j restants`, `${expiryInfo.daysRemaining} andro sisa`)}
                          )
                        </span>
                      )}
                      {expiryInfo.isExpired && (
                        <span className="ml-1.5 text-[11px]">({pick('Expirée', 'Tapitra')})</span>
                      )}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('Accès Cloud D1 & R2', 'Fidirana Cloud D1 & R2')}</span>
                <span
                  className={
                    session.cloudEnabled === false
                      ? 'font-medium text-amber-700'
                      : 'font-medium text-emerald-700'
                  }
                >
                  {session.cloudEnabled === false
                    ? pick('Désactivé pour cette licence', 'Tsy mavitrika ho an’ity licence ity')
                    : pick('Activé (20 Mo R2 essai / 100 Mo licence)', 'Mavitrika (20 Mo R2 andrana / 100 Mo licence)')}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">{pick('D1 complet / allégé', 'D1 feno / maivana')}</span>
                <span
                  className={`font-mono tabular-nums ${
                    (useLightD1 ? lightSnapshotBytes : fullSnapshotBytes) > 400 * 1024
                      ? 'text-amber-700 font-semibold'
                      : 'text-slate-800'
                  }`}
                >
                  {formatBytes(fullSnapshotBytes)} / {formatBytes(lightSnapshotBytes)} · rév.{' '}
                  {session.revision}
                </span>
              </div>
            </div>

            {(expiryInfo.isExpiringSoon || expiryInfo.isExpired) && expiryInfo.expiresAt && (
              <div
                className={`rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
                  expiryInfo.isExpired || (expiryInfo.daysRemaining ?? 7) <= 2
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <strong>
                  {expiryInfo.isExpired
                    ? pick('Licence expirée : ', 'Tapitra ny licence : ')
                    : pick('Rappel avant expiration : ', 'Fampahatsiahivana mialoha ny fahataperana : ')}
                </strong>
                {expiryInfo.isExpired
                  ? pick(
                      `expirée le ${formatDateTime(expiryInfo.expiresAt)}. Saisissez un code de licence ci-dessous pour réactiver la boutique.`,
                      `tapitra ny ${formatDateTime(expiryInfo.expiresAt)}. Ampidiro eto ambany ny kaody licence mba hamerenana ny fampiasana.`,
                    )
                  : pick(
                      `il reste ${expiryInfo.daysRemaining} jour(s) (${expiryInfo.hoursRemaining} h) avant le ${formatDateTime(expiryInfo.expiresAt)}. Pensez à activer votre licence définitive ou exporter un backup JSON.`,
                      `${expiryInfo.daysRemaining} andro (${expiryInfo.hoursRemaining} ora) sisa alohan’ny ${formatDateTime(expiryInfo.expiresAt)}. Aza adino ny mampiditra licence na mitahiry backup JSON.`,
                    )}
              </div>
            )}

            {inlineImagesCount > 0 && (
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useLightD1}
                  onChange={(e) => setUseLightD1(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Envoi <strong>D1 allégé</strong> (retire les {inlineImagesCount} photo(s) inline pour rester sous 450 Ko). Les photos restent incluses dans les archives <strong>R2</strong> et <strong>Téléchargements</strong>.
                </span>
              </label>
            )}

            <form onSubmit={handleActivateLicense} className="space-y-1">
              <span className="text-xs font-medium text-slate-700">
                {pick('Code de licence commerçant', 'Kaody licence ho an’ny mpivarotra')}
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={licenseCode}
                  onChange={(e) => setLicenseCode(e.target.value)}
                  placeholder="APF-XXXXX-XXXXX-XXXXX-XXXXX"
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
                <button
                  type="submit"
                  disabled={actionBusy !== null || !licenseCode.trim()}
                  className="px-3 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] disabled:opacity-50 whitespace-nowrap"
                >
                  {pick('Activer', 'Alefaso')}
                </button>
              </div>
            </form>

            {actionMessage && (
              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 leading-relaxed">
                {actionMessage}
              </p>
            )}

            {conflictOpen && (
              <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 space-y-2 text-xs">
                <p className="font-semibold text-amber-900">
                  {pick('Conflit de version D1 détecté (HTTP 409)', 'Misy fifanoherana dika D1 (HTTP 409)')}
                  {conflictRemoteRevision !== null ? ` · rév. Cloud ${conflictRemoteRevision}` : ''}
                </p>
                <p className="text-amber-800">
                  {pick(
                    'Une version plus récente existe sur le Cloud. Choisissez quelle copie conserver :',
                    'Misy dika vaovao kokoa ao amin’ny Cloud. Fidio izay tianao hotehirizina :',
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handlePullCloud}
                    className="px-2.5 py-1.5 bg-white border border-amber-300 text-amber-900 font-medium rounded-md hover:bg-amber-100"
                  >
                    {pick('Charger version Cloud', 'Alao ny dika Cloud')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePushCloud(conflictRemoteRevision ?? session.revision + 1)}
                    className="px-2.5 py-1.5 bg-amber-700 text-white font-medium rounded-md hover:bg-amber-800"
                  >
                    {pick('Forcer ma version locale', 'Terena ny dika eto an-toerana')}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleStartTrial}
                  className="py-2 px-2 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  {pick('Essai 168 h', 'Andrana 168 h')}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleVerifyLicense}
                  className="py-2 px-2 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1 disabled:opacity-50 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F4C3A]" />
                  {pick('Vérifier', 'Hamarino')}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleRefreshQuotaAndFiles}
                  className="py-2 px-2 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  Quotas
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => handlePushCloud()}
                  className="py-2 px-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {pick('Envoyer D1', 'Alefa D1')}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handlePullCloud}
                  className="py-2 px-3 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  {pick('Récupérer D1', 'Alao D1')}
                </button>
              </div>
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={handleBackupToR2}
                className="w-full py-2.5 px-3 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <HardDrive className="w-3.5 h-3.5" />
                {pick(
                  'Sauvegarder archive complète (avec photos) sur R2',
                  'Tehirizo ny rakitra feno (misy sary) ao amin’ny R2',
                )}
              </button>
            </div>

            {quota?.ok && (
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                <p className="font-semibold text-slate-800">
                  {pick('Utilisation en direct', 'Fampiasana mivantana')}
                </p>
                {quota.d1 && (
                  <div className="flex justify-between font-mono text-slate-600">
                    <span>D1</span>
                    <span>
                      {formatBytes(quota.d1.usedBytes)} / {formatBytes(quota.d1.maxBytes)}
                    </span>
                  </div>
                )}
                {quota.r2 && (
                  <div className="flex justify-between font-mono text-slate-600">
                    <span>R2 ({quota.r2.fileCount ?? 0} {pick('fichier(s)', 'rakitra')})</span>
                    <span>
                      {quota.r2.available
                        ? `${formatBytes(quota.r2.usedBytes)} / ${formatBytes(quota.r2.maxBytes)}`
                        : pick('Non activé', 'Tsy mavitrika')}
                    </span>
                  </div>
                )}
              </div>
            )}

            {r2Files.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  {pick('Archives stockées sur R2', 'Rakitra voatahiry ao amin’ny R2')}
                </p>
                <div className="space-y-1.5">
                  {r2Files.map((f) => (
                    <div
                      key={f.fileId}
                      className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-medium text-slate-900 truncate">{f.fileId}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatBytes(f.sizeBytes)} · rév. {f.revision} ·{' '}
                          {formatDateTime(f.updatedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusy !== null}
                        onClick={() => handleRestoreFromR2(f.fileId)}
                        className="px-2.5 py-1 bg-white border border-slate-200 rounded-md font-medium text-[#0F4C3A] hover:bg-slate-100 shrink-0"
                      >
                        {pick('Restaurer', 'Averina')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Local Downloads Backup & Auto-backup */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t('settings_backup_title')}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {pick(
                  'Enregistre une archive complète (commandes, clients, trésorerie, photos articles et photo propriétaire) dans le dossier Téléchargements de votre appareil.',
                  'Mitahiry rakitra JSON feno (baiko, mpanjifa, vola, sarin’ny entana ary sarin’ny tompony) ao amin’ny Téléchargements.',
                )}
              </p>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900 leading-relaxed">
              <strong>{t('backup_warn_title')} :</strong> {t('backup_warn_desc')}
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoBackupOnOpen !== false}
                onChange={(e) => handleToggleAutoBackup(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold text-slate-900">{t('backup_auto_label')}</p>
                <p className="text-slate-500 mt-0.5">{t('backup_auto_desc')}</p>
              </div>
            </label>

            <div className="text-[11px] text-slate-500 space-y-1">
              <p>
                {form.lastExportedAt
                  ? `${t('backup_last_export')} ${formatDateTime(form.lastExportedAt)}`
                  : t('backup_never_done')}
              </p>
              {session.lastCloudSyncAt && (
                <p>
                  {t('backup_last_cloud')} {formatDateTime(session.lastCloudSyncAt)}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="py-2 px-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                {pick('Télécharger backup', 'Alaivo backup')}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2 px-3 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                {pick('Restaurer JSON', 'Averina avy amin’ny JSON')}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </section>

          {/* App Updates (clean check + direct download + optional collapsible details) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {t('update_title')}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {t('update_current')} <strong className="font-mono text-slate-800">v{APP_VERSION}</strong> ·{' '}
                  {isNativeAndroidApp() ? 'APK Android' : 'PWA Web'}
                </p>
              </div>
              <RefreshCw className={`w-4 h-4 text-[#0F4C3A] shrink-0 mt-1 ${updateChecking ? 'animate-spin' : ''}`} />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={updateChecking}
                onClick={() => void handleCheckUpdates()}
                className="flex-1 py-2.5 px-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updateChecking ? 'animate-spin' : ''}`} />
                {updateChecking ? t('update_checking') : t('update_check_btn')}
              </button>
              <PWAInstallButton prominent className="sm:w-auto py-2.5 px-4" />
            </div>

            {updateResult && (
              <div
                className={`p-3.5 rounded-lg border text-xs space-y-2.5 ${
                  updateResult.hasUpdate
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : updateResult.ok
                      ? 'border-slate-200 bg-slate-50 text-slate-700'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {updateResult.hasUpdate ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">
                        {t('update_available_title')} : v{updateResult.latestVersion}
                      </p>
                      {updateResult.publishedAt && (
                        <span className="text-[11px] opacity-75 font-mono">
                          {formatDateTime(updateResult.publishedAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {updateResult.apkDownloadUrl ? (
                        <a
                          href={updateResult.apkDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F4C3A] text-white font-medium rounded-md hover:bg-[#0B3A2C]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t('update_download_apk')}
                        </a>
                      ) : (
                        <p className="text-[11px] text-amber-800">{t('update_apk_pending')}</p>
                      )}

                      {updateResult.releaseNotes && (
                        <button
                          type="button"
                          onClick={() => setShowUpdateDetails((v) => !v)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-md border border-emerald-300 bg-white text-emerald-900 font-medium hover:bg-emerald-100/70"
                        >
                          {showUpdateDetails ? t('update_details_hide') : t('update_details_show')}
                          {showUpdateDetails ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    {showUpdateDetails && updateResult.releaseNotes && (
                      <div className="pt-2 border-t border-emerald-200/80 text-[11px] whitespace-pre-wrap leading-relaxed text-emerald-950/90">
                        {updateResult.releaseNotes}
                      </div>
                    )}
                  </>
                ) : updateResult.notFound ? (
                  <p>{t('update_not_found')}</p>
                ) : updateResult.ok ? (
                  <p>{t('update_up_to_date')}</p>
                ) : (
                  <p>{t('update_error')}</p>
                )}
              </div>
            )}
          </section>

          {/* About / Legal / Support / Collapsible Version History */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <Info className="w-5 h-5 text-[#0F4C3A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {pick('À propos de l’application', 'Momba ny fampiharana')}
                </h2>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  {pick(
                    'Solution de gestion commerciale tout-en-un pour commerçants et vendeurs en ligne à Madagascar : ventes directes détail & gros, réseaux sociaux, biens & services, approvisionnements locaux et import Chine, trésorerie Mobile Money, livreurs et sauvegarde Cloud.',
                    'Vahaolana fitantanana ara-barotra feno ho an’ny mpivarotra sy mpivarotra an-tambajotra eto Madagasikara : varotra mivantana antsinjarany & ambongadiny, tambajotra sosialy, entana & serivisy, famatsiana eto an-toerana sy avy any Sina, vola Mobile Money, mpitatitra ary fitahirizana Cloud.',
                  )}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 divide-y divide-slate-200 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">{pick('Application', 'Fampiharana')}</span>
                <span className="font-semibold text-slate-900">{APP_NAME}</span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">{pick('Version', 'Dika')}</span>
                <span className="font-mono font-semibold text-slate-900">
                  v{APP_VERSION} ({APP_BUILD_DATE})
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">{pick('Propriétaire', 'Tompony')}</span>
                <span className="font-semibold text-slate-900">{APP_OWNER}</span>
              </div>
              <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-500 inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#0F4C3A]" />
                  {pick('Support', 'Fanohanana')}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={`mailto:${APP_SUPPORT_EMAIL}?subject=${encodeURIComponent(`${APP_NAME} v${APP_VERSION}`)}`}
                    className="font-medium text-[#0F4C3A] hover:underline break-all"
                  >
                    {APP_SUPPORT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(APP_SUPPORT_EMAIL);
                      setEmailCopied(true);
                      onNotify(
                        pick('Adresse support copiée.', 'Voadika ny adiresy fanohanana.'),
                      );
                      window.setTimeout(() => setEmailCopied(false), 1800);
                    }}
                    className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:text-[#0F4C3A]"
                    aria-label={pick('Copier l’adresse e-mail', 'Adikao ny mailaka')}
                    title={pick('Copier l’adresse e-mail', 'Adikao ny mailaka')}
                  >
                    {emailCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
              <strong>{pick('Propriété intellectuelle & droits :', 'Zo aman-tsaina & fiarovana :')}</strong>{' '}
              {pick(
                `© ${APP_COPYRIGHT_YEAR} ${APP_OWNER} — Tous droits réservés. Le logiciel ${APP_NAME}, son interface, ses contenus et son architecture sont la propriété exclusive de ${APP_OWNER}. Toute reproduction, copie ou redistribution non autorisée est interdite.`,
                `© ${APP_COPYRIGHT_YEAR} ${APP_OWNER} — Voaaro ny zo rehetra. Ny rindranasa ${APP_NAME}, ny endriny, ny votoatiny ary ny firafiny dia fananan’i ${APP_OWNER} manokana. Voarara ny fanaovana dika mitovy na fizarana tsy nahazoana alalana.`,
              )}
            </div>

            {/* Collapsible Version History */}
            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setChangelogOpen((v) => !v)}
                className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between gap-2 text-xs font-medium text-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <History className="w-3.5 h-3.5 text-[#0F4C3A]" />
                  {pick('Historique des versions', 'Tantaran’ny dika')} ({VERSION_HISTORY.length})
                </span>
                {changelogOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>

              {changelogOpen && (
                <div className="divide-y divide-slate-200 bg-white">
                  {VERSION_HISTORY.map((entry) => (
                    <div key={entry.version} className="p-3.5 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#0F4C3A]">v{entry.version}</span>
                        <span className="font-mono text-[11px] text-slate-400">{entry.date}</span>
                      </div>
                      <p className="font-semibold text-slate-900">
                        {lang === 'mg' ? entry.titleMg : entry.titleFr}
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-600 leading-relaxed">
                        {(lang === 'mg' ? entry.changesMg : entry.changesFr).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Sample / Demo Data Management */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <Database className="w-5 h-5 text-[#0F4C3A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {t('settings_demo_title')}
                </h2>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  {pick(
                    'Chargez la boutique de démonstration pour tester tous les modules, ou effacez vos données métier pour démarrer de zéro.',
                    'Ampidiro ny tranobarotra ohatra hanandramana ny fiasa rehetra, na fafao ny angona hanombohana vaovao.',
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-slate-700">
              <span>{state.orders.length} {pick('commandes', 'baiko')}</span>
              <span>{state.products.length} {pick('articles', 'vokatra')}</span>
              <span>{state.customers.length} {pick('clients', 'mpanjifa')}</span>
              <span>{state.transactions.length} {pick('mouvements', 'fivezivezena')}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDemoOpen(true)}
                className="py-2 px-3 border border-slate-200 bg-white text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0F4C3A]" />
                {pick('Charger les exemples', 'Ampidiro ohatra')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setClearCatalogConfig(false);
                  setConfirmClearOpen(true);
                }}
                className="py-2 px-3 border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium rounded-lg hover:bg-rose-100 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {pick('Effacer les données', 'Fafao ny angona')}
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Restore confirmation modal */}
      {pendingRestore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {pick('Confirmer la restauration', 'Hamafiso ny famerenana angona')}
              </h3>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 text-sm">
              <p className="text-xs text-slate-500">
                {pick('Source', 'Loharano')} : <strong className="text-slate-800">{pendingRestore.source}</strong> (
                {pendingRestore.sizeLabel})
              </p>
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono">
                <span>{pendingRestore.state.orders.length} {pick('commandes', 'baiko')}</span>
                <span>{pendingRestore.state.products.length} {pick('articles', 'vokatra')}</span>
                <span>{pendingRestore.state.customers.length} {pick('clients', 'mpanjifa')}</span>
                <span>{pendingRestore.state.transactions.length} {pick('mouvements', 'fivezivezena')}</span>
                <span>{pendingRestore.state.suppliers.length} {pick('fournisseurs', 'mpamatsy')}</span>
                <span>{pendingRestore.state.purchases.length} {pick('arrivages', 'entana tonga')}</span>
              </div>
              <p className="text-xs text-amber-700 leading-relaxed">
                {pick(
                  'Cette action remplacera les données actuellement présentes sur cet appareil.',
                  'Hisolo ny angona rehetra eto amin’ity fitaovana ity izany.',
                )}
              </p>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-3 py-2 text-xs text-slate-600"
              >
                {t('action_cancel')}
              </button>
              <button
                type="button"
                onClick={confirmRestore}
                className="px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                {pick('Restaurer maintenant', 'Averina izao')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Load demo data confirmation modal */}
      {confirmDemoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {pick('Charger les données d’exemple', 'Hampiditra ny angona ohatra')}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDemoOpen(false)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                {pick(
                  'Cette action charge la boutique de démonstration Atelier Soa Tana (articles, commandes détail & gros, clients, fournisseurs Chine/Madagascar, livreurs et trésorerie).',
                  'Mampiditra ny tranobarotra ohatra Atelier Soa Tana ity (vokatra, baiko antsinjarany & ambongadiny, mpanjifa, mpamatsy Sina/Madagascar, mpitatitra ary vola).',
                )}
              </p>
              <p className="text-amber-700">
                {pick(
                  'Votre thème visuel, votre photo propriétaire et votre code PIN seront conservés.',
                  'Voatazona ny endrika, ny sarin’ny tompony ary ny kaody PIN.',
                )}
              </p>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDemoOpen(false)}
                className="px-3 py-2 text-xs text-slate-600"
              >
                {t('action_cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadDemoData();
                  setConfirmDemoOpen(false);
                }}
                className="px-4 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
              >
                {pick('Charger les exemples', 'Ampidiro ohatra')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear all data confirmation modal */}
      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md max-h-[92dvh] bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {pick('Effacer toutes les données ?', 'Hofafana ve ny angona rehetra ?')}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                {pick(
                  'Cette action supprime les commandes, articles, clients, fournisseurs, arrivages, livreurs, mouvements de trésorerie et créances/dettes sur cet appareil pour démarrer à zéro.',
                  'Mamafa ny baiko, vokatra, mpanjifa, mpamatsy, entana nafarana, mpitatitra, fivezivezen’ny vola ary trosa rehetra eto mba hanombohana vaovao.',
                )}
              </p>
              <p className="text-slate-500">
                {pick(
                  'Votre profil boutique, thème visuel et code PIN restent intacts. Pensez à télécharger un backup JSON avant si besoin.',
                  'Tsy voakitika ny mombamomba ny tranobarotra, ny endrika ary ny kaody PIN. Mitahiriza backup JSON aloha raha ilaina.',
                )}
              </p>
              <label className="flex items-start gap-2 pt-1 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearCatalogConfig}
                  onChange={(e) => setClearCatalogConfig(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  {pick(
                    'Réinitialiser aussi les catégories et zones de livraison',
                    'Averina amin’ny laoniny koa ny sokajy sy faritra fanaterana',
                  )}
                </span>
              </label>
            </div>
            <div className="px-4 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-3 py-2 text-xs text-slate-600"
              >
                {t('action_cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAllData({ resetCatalogConfig: clearCatalogConfig });
                  setConfirmClearOpen(false);
                }}
                className="px-4 py-2 bg-rose-700 text-white text-xs font-medium rounded-lg hover:bg-rose-800"
              >
                {pick('Effacer définitivement', 'Fafao tanteraka')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

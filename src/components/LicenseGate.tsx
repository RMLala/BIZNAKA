import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type { LicenseSession } from '../types/biznaka';
import {
  activateAppForgeLicense,
  checkWorkerHealth,
  saveLicenseSession,
  startAppForgeTrial,
  verifyCloudLicense,
} from '../lib/storage';
import { APP_NAME, APP_VERSION_LABEL } from '../lib/version';
import { BiznakaLogo } from './BiznakaLogo';
import { useI18n } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface LicenseGateProps {
  session: LicenseSession;
  shopName: string;
  isExpired: boolean;
  onActivated: (nextSession: LicenseSession) => void;
  onEnterReadOnly: () => void;
}

export function LicenseGate({
  session,
  shopName,
  isExpired,
  onActivated,
  onEnterReadOnly,
}: LicenseGateProps) {
  const { lang, setLang, t, pick } = useI18n();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'trial' | 'activate' | 'verify' | null>(null);
  const [message, setMessage] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(
    null,
  );
  const [workerOk, setWorkerOk] = useState<boolean | null>(null);

  const checkHealth = () => {
    setWorkerOk(null);
    checkWorkerHealth()
      .then((res) => setWorkerOk(Boolean(res.ok)))
      .catch(() => setWorkerOk(false));
  };

  useEffect(() => {
    checkHealth();
  }, []);

  const persistAndContinue = (next: LicenseSession) => {
    saveLicenseSession(next);
    onActivated(next);
  };

  const handleStartTrial = async () => {
    setBusy('trial');
    setMessage(null);
    try {
      const res = await startAppForgeTrial(session.installationId);
      if (res.ok && res.token) {
        persistAndContinue({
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
      } else {
        setMessage({ kind: 'error', text: res.message });
      }
    } catch {
      setMessage({
        kind: 'error',
        text: 'Erreur réseau lors de la demande d’essai. Vérifiez votre connexion internet.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy('activate');
    setMessage(null);
    try {
      const res = await activateAppForgeLicense(session.installationId, code.trim());
      if (res.ok && res.token) {
        persistAndContinue({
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
      } else {
        setMessage({ kind: 'error', text: res.message });
      }
    } catch {
      setMessage({
        kind: 'error',
        text: 'Impossible de valider cette clé. Vérifiez votre connexion internet.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyExisting = async () => {
    setBusy('verify');
    setMessage(null);
    try {
      const res = await verifyCloudLicense(session.installationId, session.token);
      if (res.valid) {
        persistAndContinue({
          ...session,
          kind: res.kind || session.kind,
          licenseMode: res.licenseMode || session.licenseMode,
          expiresAt: res.expiresAt || session.expiresAt,
          cloudEnabled: res.cloudEnabled,
          expired: false,
          revoked: false,
          lastVerifiedAt: new Date().toISOString(),
        });
      } else {
        setMessage({ kind: 'error', text: res.message });
        if (res.expired || res.revoked || res.invalid) {
          saveLicenseSession({
            ...session,
            token: '',
            cloudToken: '',
            cloudExpiresAt: undefined,
            expired: Boolean(res.expired),
            revoked: Boolean(res.revoked || res.invalid),
            lastVerifiedAt: new Date().toISOString(),
          });
        }
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 sm:py-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <BiznakaLogo size="md" />
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <PWAInstallButton compact />
            {setLang && (
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                {(['fr', 'mg'] as const).map((codeLang) => (
                  <button
                    key={codeLang}
                    type="button"
                    onClick={() => setLang(codeLang)}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                      lang === codeLang ? 'bg-white text-[#0F4C3A] shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {codeLang}
                  </button>
                ))}
              </div>
            )}
            {workerOk === null ? (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {pick('Vérification...', 'Manamarina...')}
              </span>
            ) : workerOk ? (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {pick('Serveur actif', 'Mandeha ny serveur')}
              </span>
            ) : (
              <button
                type="button"
                onClick={checkHealth}
                className="inline-flex items-center gap-1 text-amber-700 hover:underline"
              >
                <WifiOff className="w-3.5 h-3.5" />
                {pick('Hors ligne · Réessayer', 'Tsy misy internet · Avereno')}
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-7 space-y-5 sm:space-y-6">
          <div className="space-y-2">
            {isExpired ? (
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-sm">
                    {pick('Licence ou essai expiré', 'Tapitra ny licence na andrana')}
                  </p>
                  <p className="mt-0.5">
                    {pick(
                      'Les modifications et le mode hors ligne sont suspendus. Activez une licence commerciale pour reprendre vos saisies, ou ouvrez le mode consultation pour exporter vos sauvegardes.',
                      'Najanona ny fanovana sy ny fampiasana tsy misy internet. Ampidiro ny licence ara-barotra raha hanohy, na sokafy ny fijerena ihany hamoahana ny tahirinao.',
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  {pick(`Activation de ${APP_NAME}`, `Fandefasana ny ${APP_NAME}`)}
                </h1>
                <p className="mt-1 text-sm text-slate-500 leading-relaxed">
                  {pick(
                    'Activez votre essai gratuit de 7 jours ou saisissez votre code de licence pour débloquer la gestion complète de',
                    'Alefaso ny andrana maimaim-poana 7 andro na ampidiro ny kaody licence hanokafana ny fitantanana feno ho an’i',
                  )}{' '}
                  <strong className="text-slate-700">{shopName}</strong>.
                </p>
              </div>
            )}
          </div>

          {message && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl text-xs leading-relaxed border ${
                message.kind === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : message.kind === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* Free 7-day trial */}
          {!isExpired && (
            <div className="p-4 rounded-xl border border-[#0F4C3A]/20 bg-[#ECF4F1]/60 space-y-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#0F4C3A] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <p className="font-semibold text-slate-900">
                    {pick('Essai gratuit 7 jours (168 h)', 'Andrana maimaim-poana 7 andro (168 ora)')}
                  </p>
                  <p className="mt-0.5">
                    {pick(
                      'Accès complet hors ligne et en ligne, sauvegarde Cloud D1/R2 et gestion commerciale illimitée pendant 7 jours.',
                      'Fidirana feno na tsy misy na misy internet, fitahirizana Cloud D1/R2 ary fitantanana ara-barotra mandritra ny 7 andro.',
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleStartTrial}
                className="w-full py-2.5 px-4 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors"
              >
                {busy === 'trial' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {t('gate_trial_btn')}
              </button>
            </div>
          )}

          {/* License key activation */}
          <form onSubmit={handleActivate} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0F4C3A]" />
                {isExpired
                  ? pick('Renouveler avec un code de licence', 'Havaozy amin’ny kaody licence')
                  : pick('Vous avez déjà une clé de licence ?', 'Efa manana kaody licence ve ianao ?')}
              </span>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ex. APF-XXXXX-XXXXX-XXXXX-XXXXX"
                className="w-full px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-[#0F4C3A]"
              />
            </label>
            <button
              type="submit"
              disabled={busy !== null || !code.trim()}
              className={`w-full py-2.5 px-4 text-sm font-medium rounded-lg disabled:opacity-50 flex items-center justify-center gap-2 transition-colors ${
                isExpired
                  ? 'bg-[#0F4C3A] text-white hover:bg-[#0B3A2C]'
                  : 'border border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
              }`}
            >
              {busy === 'activate' && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('gate_activate_btn')}
            </button>
          </form>

          {/* Secondary actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {session.token ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleVerifyExisting}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline disabled:opacity-50"
              >
                {busy === 'verify' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {pick('Re-vérifier auprès du serveur', 'Hamarino amin’ny serveur indray')}
              </button>
            ) : (
              <span className="text-[11px] font-mono text-slate-400 truncate">
                ID : {session.installationId.slice(0, 14)}…
              </span>
            )}

            <button
              type="button"
              onClick={onEnterReadOnly}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              {t('gate_readonly_btn')}
            </button>
          </div>

          <p className="text-[11px] text-center text-slate-400 font-mono">
            {APP_VERSION_LABEL} · BIZNAKA
          </p>
        </div>
      </div>
    </div>
  );
}

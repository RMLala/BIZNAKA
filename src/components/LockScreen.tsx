import { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock, ShieldCheck } from 'lucide-react';
import type { SecurityConfig } from '../types/biznaka';
import {
  authenticateBiometric,
  hashPin,
  isPlatformBiometricAvailable,
  registerBiometric,
  saveSecurityConfig,
  verifyPin,
} from '../lib/security';
import { BiznakaLogo } from './BiznakaLogo';
import { useI18n } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface LockScreenProps {
  config: SecurityConfig;
  shopName: string;
  ownerName: string;
  ownerAvatarUrl: string;
  onConfigChange: (next: SecurityConfig) => void;
  onUnlock: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function LockScreen({
  config,
  shopName,
  ownerName,
  ownerAvatarUrl,
  onConfigChange,
  onUnlock,
}: LockScreenProps) {
  const { lang, setLang, t, pick } = useI18n();
  const isSetupMode = !config.pinHash;
  const [step, setStep] = useState<'enter' | 'create' | 'confirm'>(isSetupMode ? 'create' : 'enter');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    isPlatformBiometricAvailable().then(setBioAvailable);
  }, []);

  useEffect(() => {
    if (!config.lockedUntil) {
      setLockSeconds(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((config.lockedUntil! - Date.now()) / 1000));
      setLockSeconds(rem);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [config.lockedUntil]);

  // Trigger biometric prompt automatically once on unlock screen if enabled
  useEffect(() => {
    if (isSetupMode || !config.biometricEnabled || !config.biometricCredentialId) return;
    let active = true;
    isPlatformBiometricAvailable().then((ok) => {
      if (!ok || !active) return;
      authenticateBiometric(config.biometricCredentialId).then((verified) => {
        if (verified && active) onUnlock();
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDigit = async (digit: string) => {
    if (busy || lockSeconds > 0) return;
    if (digit === 'del') {
      setPin((p) => p.slice(0, -1));
      setError(null);
      return;
    }
    if (!digit || pin.length >= 4) return;
    const nextPin = pin + digit;
    setPin(nextPin);
    setError(null);

    if (nextPin.length < 4) return;

    if (step === 'create') {
      setFirstPin(nextPin);
      setPin('');
      setStep('confirm');
      return;
    }

    if (step === 'confirm') {
      if (nextPin !== firstPin) {
        setError(
          pick('Les deux codes PIN ne correspondent pas.', 'Tsy mitovy ireo kaody PIN roa ireo.'),
        );
        setPin('');
        setFirstPin('');
        setStep('create');
        return;
      }
      setBusy(true);
      const { hash, salt } = await hashPin(nextPin);
      const updated: SecurityConfig = {
        ...config,
        pinHash: hash,
        pinSalt: salt,
        dismissedSetup: false,
        failedAttempts: 0,
        lockedUntil: undefined,
      };
      saveSecurityConfig(updated);
      onConfigChange(updated);
      setBusy(false);
      onUnlock();
      return;
    }

    // Enter / Unlock mode
    setBusy(true);
    const res = await verifyPin(nextPin, config);
    onConfigChange(res.nextConfig);
    setBusy(false);
    if (res.ok) {
      setPin('');
      onUnlock();
    } else {
      setPin('');
      if (res.lockedMsRemaining) {
        setError(
          pick(
            `Trop d’essais. Patientez ${Math.ceil(res.lockedMsRemaining / 1000)} s.`,
            `Be loatra ny fanandramana. Miandrasa ${Math.ceil(res.lockedMsRemaining / 1000)} s.`,
          ),
        );
      } else {
        setError(
          pick(
            `Code PIN incorrect (${res.nextConfig.failedAttempts}/5).`,
            `Diso ny kaody PIN (${res.nextConfig.failedAttempts}/5).`,
          ),
        );
      }
    }
  };

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleDigit('del');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleBiometricUnlock = async () => {
    setBusy(true);
    setError(null);
    const ok = await authenticateBiometric(config.biometricCredentialId);
    setBusy(false);
    if (ok) {
      onUnlock();
    } else {
      setError(
        pick(
          'Vérification biométrique annulée ou non reconnue.',
          'Najanona na tsy voamarina ny biométrie.',
        ),
      );
    }
  };

  const handleEnableBioFirst = async () => {
    setBusy(true);
    const credId = await registerBiometric(ownerName || shopName);
    setBusy(false);
    if (!credId) {
      setError(
        pick(
          'Biométrie indisponible sur cet appareil. Créez plutôt un code PIN.',
          'Tsy mandeha amin’ity fitaovana ity ny biométrie. Mamoròna kaody PIN.',
        ),
      );
      return;
    }
    const updated: SecurityConfig = {
      ...config,
      biometricEnabled: true,
      biometricCredentialId: credId,
    };
    saveSecurityConfig(updated);
    onConfigChange(updated);
    setError(null);
  };

  const handleSkipSetup = () => {
    const updated: SecurityConfig = { ...config, dismissedSetup: true };
    saveSecurityConfig(updated);
    onConfigChange(updated);
    onUnlock();
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center p-3.5 sm:p-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 sm:p-7 space-y-4 sm:space-y-6">
        <div className="flex items-center justify-between gap-2">
          <PWAInstallButton compact />
          {setLang && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 ml-auto">
              {(['fr', 'mg'] as const).map((codeLang) => (
                <button
                  key={codeLang}
                  type="button"
                  onClick={() => setLang(codeLang)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                    lang === codeLang ? 'bg-white text-[#0F4C3A] shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {codeLang}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col items-center text-center space-y-2.5 sm:space-y-3">
          <BiznakaLogo size="md" />
          <div className="relative">
            <img
              src={ownerAvatarUrl}
              alt={ownerName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border-2 border-[var(--border-color)]"
            />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
              {isSetupMode ? <ShieldCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            </span>
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              {step === 'create'
                ? pick('Sécurisez votre boutique', 'Arovy ny tranobarotrao')
                : step === 'confirm'
                  ? pick('Confirmez votre code PIN', 'Hamafiso ny kaody PIN')
                  : shopName}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {step === 'create'
                ? pick(
                    'Créez un code PIN à 4 chiffres pour protéger votre caisse et vos données.',
                    'Mamoròna kaody PIN isa 4 hiarovana ny kazy sy ny angonao.',
                  )
                : step === 'confirm'
                  ? pick('Saisissez une deuxième fois le même code PIN.', 'Ampidiro fanindroany ilay kaody PIN.')
                  : pick(
                      `Bonjour ${ownerName} — saisissez votre code PIN.`,
                      `Manao ahoana ${ownerName} — ampidiro ny kaody PIN.`,
                    )}
            </p>
          </div>
        </div>

        {/* 4 PIN dots */}
        <div className="flex items-center justify-center gap-4 py-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full transition-all border ${
                i < pin.length
                  ? 'bg-[var(--accent)] border-[var(--accent)] scale-110'
                  : 'bg-transparent border-[var(--border-color)]'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-xs font-medium text-rose-600">{error}</p>
        )}
        {lockSeconds > 0 && (
          <p className="text-center text-xs font-mono text-amber-600">
            {pick('Verrouillage temporaire', 'Mihidy vetivety')} : {lockSeconds} s
          </p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
          {DIGITS.map((d, idx) => {
            if (d === '') {
              if (!isSetupMode && config.biometricEnabled && bioAvailable) {
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={busy}
                    onClick={handleBiometricUnlock}
                    title="Déverrouiller par empreinte / Face ID"
                    aria-label="Déverrouiller par biométrie"
                    className="h-14 rounded-xl border border-[var(--border-color)] flex items-center justify-center text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <Fingerprint className="w-6 h-6" />
                  </button>
                );
              }
              return <div key={idx} />;
            }
            if (d === 'del') {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDigit('del')}
                  aria-label="Effacer"
                  className="h-14 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] transition-colors"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={busy || lockSeconds > 0}
                onClick={() => handleDigit(d)}
                className="h-14 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] text-xl font-semibold font-mono hover:bg-[var(--bg-subtle)] active:scale-95 transition-all disabled:opacity-40"
              >
                {d}
              </button>
            );
          })}
        </div>

        {/* Biometric setup/unlock CTA */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)] text-center">
          {!isSetupMode && config.biometricEnabled && bioAvailable && (
            <button
              type="button"
              disabled={busy}
              onClick={handleBiometricUnlock}
              className="w-full py-2 px-3 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium inline-flex items-center justify-center gap-2 hover:opacity-90"
            >
              <Fingerprint className="w-4 h-4" />
              {t('lock_bio')}
            </button>
          )}
          {isSetupMode && bioAvailable && !config.biometricEnabled && (
            <button
              type="button"
              disabled={busy}
              onClick={handleEnableBioFirst}
              className="w-full py-2 px-3 rounded-lg border border-[var(--border-color)] text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-[var(--bg-subtle)]"
            >
              <Fingerprint className="w-4 h-4 text-[var(--accent)]" />
              {pick('Activer aussi la biométrie', 'Alefaso koa ny biométrie')}
            </button>
          )}
          {isSetupMode && config.biometricEnabled && (
            <p className="text-xs text-emerald-700 font-medium">
              {pick(
                'Biométrie enregistrée — terminez en choisissant votre PIN de secours.',
                'Voatahiry ny biométrie — farano amin’ny fisafidianana PIN fiarovana.',
              )}
            </p>
          )}
          {isSetupMode && (
            <button
              type="button"
              onClick={handleSkipSetup}
              className="text-xs text-[var(--text-muted)] hover:underline pt-1"
            >
              {pick('Configurer plus tard dans Paramètres', 'Handrindra aoriana ao amin’ny Fandrindrana')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

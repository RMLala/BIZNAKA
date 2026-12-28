import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  BiznakaState,
  CloudConfigStatus,
  LogoConceptId,
  ShopSettings,
} from '../types/biznaka';
import {
  BiznakaLogo,
  LOGO_CONCEPTS,
  downloadLogoPng,
  downloadLogoSvg,
} from './BiznakaLogo';
import {
  fetchCloudConfigStatus,
  pullSnapshotFromCloud,
  pushSnapshotToCloud,
  verifyCloudLicense,
} from '../lib/storage';

interface BrandAndCloudViewProps {
  state: BiznakaState;
  onUpdateSettings: (next: ShopSettings) => void;
  onImportState: (next: BiznakaState) => void;
  onNotify: (msg: string) => void;
}

export function BrandAndCloudView({
  state,
  onUpdateSettings,
  onImportState,
  onNotify,
}: BrandAndCloudViewProps) {
  const [tab, setTab] = useState<'logos' | 'settings'>('logos');
  const [form, setForm] = useState<ShopSettings>(state.settings);
  const [cloudStatus, setCloudStatus] = useState<CloudConfigStatus | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm(state.settings);
  }, [state.settings]);

  useEffect(() => {
    let active = true;
    fetchCloudConfigStatus().then((res) => {
      if (active) setCloudStatus(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectActiveLogo = (id: LogoConceptId) => {
    onUpdateSettings({ ...state.settings, defaultLogo: id });
    onNotify('Logo actif mis à jour sur toute l’application.');
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(form);
    onNotify('Paramètres de la boutique enregistrés.');
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `biznaka-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Sauvegarde JSON téléchargée.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BiznakaState;
        if (!Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
          onNotify('Fichier JSON invalide.');
          return;
        }
        onImportState(parsed);
        onNotify('Sauvegarde restaurée avec succès.');
      } catch {
        onNotify('Impossible de lire ce fichier de sauvegarde.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleVerifyLicense = async () => {
    setActionBusy('license');
    setActionMessage(null);
    try {
      const res = await verifyCloudLicense(state.settings.shopName);
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de la vérification serveur.');
    } finally {
      setActionBusy(null);
    }
  };

  const handlePushCloud = async () => {
    setActionBusy('push');
    setActionMessage(null);
    try {
      const res = await pushSnapshotToCloud(state);
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de l’envoi vers Cloudflare.');
    } finally {
      setActionBusy(null);
    }
  };

  const handlePullCloud = async () => {
    setActionBusy('pull');
    setActionMessage(null);
    try {
      const res = await pullSnapshotFromCloud();
      if (res.snapshot && Array.isArray(res.snapshot.orders)) {
        onImportState(res.snapshot);
      }
      setActionMessage(res.message);
    } catch {
      setActionMessage('Erreur lors de la récupération Cloudflare.');
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Identité visuelle & Cloudflare
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Choisissez votre logo officiel BIZNAKA et gérez la configuration boutique et licence.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('logos')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'logos'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Propositions de logo
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'settings'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Boutique & Cloudflare
          </button>
        </div>
      </div>

      {tab === 'logos' ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {LOGO_CONCEPTS.map((concept) => {
              const isActive = state.settings.defaultLogo === concept.id;
              return (
                <div
                  key={concept.id}
                  className={`bg-white border rounded-xl p-6 flex flex-col justify-between gap-6 transition-colors ${
                    isActive ? 'border-[#0F4C3A]' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {concept.recommended ? 'Recommandé' : 'Proposition'}
                          {isActive ? ' · Actif dans l’app' : ''}
                        </p>
                        <h2 className="mt-1 text-lg font-semibold text-slate-900">
                          {concept.name}
                        </h2>
                        <p className="text-sm text-slate-500">{concept.subtitle}</p>
                      </div>
                    </div>

                    {/* Light & Dark lockup preview */}
                    <div className="grid grid-cols-1 gap-3">
                      <div className="h-24 rounded-lg bg-[#F6F7F8] border border-slate-200/80 flex items-center justify-center px-4">
                        <BiznakaLogo concept={concept.id} variant="color" size="lg" />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="h-16 rounded-lg bg-[#0F4C3A] flex items-center justify-center">
                          <BiznakaLogo
                            concept={concept.id}
                            variant="light"
                            size="md"
                            showWordmark={false}
                          />
                        </div>
                        <div className="h-16 rounded-lg bg-slate-950 flex items-center justify-center">
                          <BiznakaLogo
                            concept={concept.id}
                            variant="light"
                            size="sm"
                            showWordmark
                          />
                        </div>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-600">{concept.rationale}</p>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <p className="text-xs font-medium text-slate-700">Usage idéal</p>
                      <p className="text-xs text-slate-500 leading-relaxed">{concept.bestFor}</p>
                    </div>

                    <div className="flex items-center gap-4 pt-1">
                      {concept.palette.map((swatch) => (
                        <div key={swatch.hex} className="flex items-center gap-1.5">
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-black/10 shrink-0"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {swatch.hex}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleSelectActiveLogo(concept.id)}
                      className={`w-full py-2 px-4 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                        isActive
                          ? 'bg-[#ECF4F1] text-[#0F4C3A]'
                          : 'bg-[#0F4C3A] text-white hover:bg-[#0B3A2C]'
                      }`}
                    >
                      {isActive && <Check className="w-4 h-4" />}
                      {isActive ? 'Logo actif' : 'Utiliser ce logo'}
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => downloadLogoSvg(concept.id, 'color', true)}
                        className="py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        SVG
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadLogoPng(concept.id, 'color', true)}
                        className="py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PNG HD
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Shop profile & Mobile Money */}
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
          >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Informations boutique & Mobile Money
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Utilisées dans vos messages WhatsApp, confirmations Messenger et reçus imprimables.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Nom de la boutique</span>
                <input
                  type="text"
                  value={form.shopName}
                  onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Responsable</span>
                <input
                  type="text"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Téléphone principal</span>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Ville</span>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">Adresse physique / point de retrait</span>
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
                <span className="text-xs font-medium text-slate-700">Numéro MVola</span>
                <input
                  type="text"
                  value={form.mvolaNumber}
                  onChange={(e) => setForm({ ...form, mvolaNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Numéro Orange Money</span>
                <input
                  type="text"
                  value={form.orangeMoneyNumber}
                  onChange={(e) => setForm({ ...form, orangeMoneyNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Numéro Airtel Money</span>
                <input
                  type="text"
                  value={form.airtelMoneyNumber}
                  onChange={(e) => setForm({ ...form, airtelMoneyNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Pied de reçu / politique d’échange</span>
              <input
                type="text"
                value={form.receiptFooter}
                onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C3A]"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                className="py-2 px-5 bg-[#0F4C3A] text-white text-sm font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors whitespace-nowrap"
              >
                Enregistrer
              </button>
            </div>
          </form>

          {/* Cloudflare Cloud & License status (strictly server-side env vars, no API key inputs) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-start gap-3">
                <Cloud className="w-5 h-5 text-[#0F4C3A] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Cloudflare Cloud & Licence
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    Connexion proxy côté serveur prête pour votre configuration Cloudflare Worker / D1 / Licence. Les clés secrètes restent exclusivement dans les variables d’environnement serveur.
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-slate-600">Mode actif</span>
                  <span className="font-medium text-slate-900">
                    {cloudStatus?.cloudConfigured ? 'Cloudflare connecté' : 'Stockage local navigateur'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-500">CLOUDFLARE_WORKER_URL</span>
                  <span className={cloudStatus?.configuredVars?.CLOUDFLARE_WORKER_URL ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                    {cloudStatus?.configuredVars?.CLOUDFLARE_WORKER_URL ? 'Défini' : 'À configurer'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-500">CLOUDFLARE_D1_DATABASE_ID</span>
                  <span className={cloudStatus?.configuredVars?.CLOUDFLARE_D1_DATABASE_ID ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                    {cloudStatus?.configuredVars?.CLOUDFLARE_D1_DATABASE_ID ? 'Défini' : 'À configurer'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-500">CLOUDFLARE_LICENSE_URL</span>
                  <span className={cloudStatus?.configuredVars?.CLOUDFLARE_LICENSE_URL ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                    {cloudStatus?.configuredVars?.CLOUDFLARE_LICENSE_URL ? 'Défini' : 'À configurer'}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-500">BIZNAKA_LICENSE_KEY</span>
                  <span className={cloudStatus?.configuredVars?.BIZNAKA_LICENSE_KEY ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                    {cloudStatus?.configuredVars?.BIZNAKA_LICENSE_KEY ? 'Défini' : 'À configurer'}
                  </span>
                </div>
              </div>

              {actionMessage && (
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 leading-relaxed">
                  {actionMessage}
                </p>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleVerifyLicense}
                  className="w-full py-2 px-4 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4 text-[#0F4C3A]" />
                  {actionBusy === 'license' ? 'Vérification...' : 'Vérifier la licence Cloudflare'}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={handlePushCloud}
                    className="py-2 px-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Envoyer
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={handlePullCloud}
                    className="py-2 px-3 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Récupérer
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Sauvegarde locale</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Exportez ou restaurez vos commandes, produits et clients en un fichier JSON.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="py-2 px-3 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exporter JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2 px-3 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importer JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

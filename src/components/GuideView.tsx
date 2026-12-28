import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Search } from 'lucide-react';
import type { AppSection } from '../types/biznaka';
import { APP_NAME } from '../lib/version';

interface GuideViewProps {
  onNavigate: (section: AppSection) => void;
}

interface QuickStartStep {
  step: string;
  title: string;
  detail: string;
  section: AppSection;
  cta: string;
}

interface GuideArticle {
  id: string;
  section: AppSection;
  sectionLabel: string;
  title: string;
  summary: string;
  steps: string[];
}

const QUICK_START: QuickStartStep[] = [
  {
    step: '01',
    title: 'Configurer votre boutique & sécurité',
    detail: 'Renseignez nom, ville, numéros MVola / Orange / Airtel, photo propriétaire, thème et code PIN à 4 chiffres.',
    section: 'settings',
    cta: 'Ouvrir Paramètres',
  },
  {
    step: '02',
    title: 'Créer vos catégories & articles',
    detail: 'Ajoutez vos produits avec prix détail, prix de gros, coût d’achat et photo (compression auto ~20–55 Ko).',
    section: 'products',
    cta: 'Ouvrir Catalogue',
  },
  {
    step: '03',
    title: 'Paramétrer vos livreurs & tarifs zones',
    detail: 'Enregistrez vos motards Antananarivo, coopératives taxi-brousse et frais par zone.',
    section: 'logistics',
    cta: 'Ouvrir Livreurs',
  },
  {
    step: '04',
    title: 'Enregistrer votre première vente',
    detail: 'Choisissez Vente directe / Boutique ou réseau social, mode Détail ou Gros, paiement et acompte.',
    section: 'orders',
    cta: 'Ouvrir Commandes',
  },
];

const DAILY_ROUTINE: string[] = [
  'Matin : vérifiez le tableau de bord (alertes stock, livraisons du jour, arrivages en transit).',
  'Journée : saisissez chaque vente (boutique, Facebook Live, WhatsApp, Instagram, TikTok) avec son mode de paiement.',
  'Après-midi : confirmez les acomptes Mobile Money et assignez les commandes prêtes à vos livreurs.',
  'Soir : encaissez les reversements d’espèces des motards, notez vos dépenses (pub, sacs, loyer) et lancez une sauvegarde.',
];

const ARTICLES: GuideArticle[] = [
  {
    id: 'g1',
    section: 'orders',
    sectionLabel: 'Aller aux Commandes',
    title: 'Ventes directes & sociales (Détail / Gros)',
    summary: 'Du premier message client ou passage boutique jusqu’à la facture imprimable.',
    steps: [
      'Cliquez sur « Nouvelle commande » puis choisissez le canal (Vente directe / Boutique, Facebook Live, WhatsApp, Instagram ou TikTok).',
      'Basculez entre « Détail » et « Gros » : le prix de gros enregistré sur l’article s’applique automatiquement.',
      'Ajoutez un acompte partiel si besoin : le solde bascule automatiquement dans Trésorerie → Créances.',
      'Utilisez le bouton « Modifier » pour corriger n’importe quelle commande (articles, prix unitaires, remise, date, statut, livreur).',
      'Copiez en 1 clic le récapitulatif client (Messenger/WhatsApp) ou la fiche livreur.',
    ],
  },
  {
    id: 'g2',
    section: 'products',
    sectionLabel: 'Aller au Catalogue',
    title: 'Catalogue, stock & catégories personnalisées',
    summary: 'Gardez vos marges claires et vos photos légères même hors-ligne.',
    steps: [
      'Cliquez sur « Gérer catégories » pour créer, renommer ou supprimer vos familles d’articles.',
      'Pour chaque article, saisissez coût d’achat, prix détail, prix de gros, quantité min. de gros et seuil d’alerte stock.',
      'Importez une photo : elle est automatiquement redimensionnée et compressée (~20–55 Ko).',
    ],
  },
  {
    id: 'g3',
    section: 'suppliers',
    sectionLabel: 'Aller aux Fournisseurs',
    title: 'Fournisseurs locaux & import Chine',
    summary: 'Calculez le coût de revient unitaire réel en Ariary (taux CNY/USD + fret + douane).',
    steps: [
      'Ajoutez vos fournisseurs locaux (MGA) ou chinois (CNY/USD) avec leurs contacts WeChat/WhatsApp.',
      'Créez un « Nouvel arrivage » et saisissez prix devise, taux de change, cargo, douane et acompte payé.',
      'À tout moment, cliquez sur « Modifier » pour ajuster un arrivage ou mettre à jour son suivi.',
      'À la réception du colis, cliquez sur « Réceptionner en stock » : quantités et coûts de revient sont mis à jour automatiquement.',
    ],
  },
  {
    id: 'g4',
    section: 'finance',
    sectionLabel: 'Aller à Trésorerie',
    title: 'Trésorerie, créances, dettes & rentabilité',
    summary: 'Pilotez MVola, Orange Money, Airtel Money, Espèces, Banque et votre résultat net.',
    steps: [
      'Consultez vos soldes réels par portefeuille et filtrez le journal par période, compte ou sens.',
      'Cliquez sur une écriture pour la modifier ou la supprimer ; ajoutez vos dépenses (pub, emballage, loyer, salaires, livreurs).',
      'Dans « Créances » et « Dettes », créez, modifiez ou soldez vos échéances manuelles et commandes à crédit.',
      'Exportez votre journal comptable en CSV compatible Excel.',
    ],
  },
  {
    id: 'g5',
    section: 'logistics',
    sectionLabel: 'Aller aux Livreurs',
    title: 'Livreurs, tournées & reversements espèces',
    summary: 'Suivez exactement le cash détenu par chaque motard ou coopérative province.',
    steps: [
      'Ajoutez vos livreurs (motard Tana, coursier interne, taxi-brousse) et personnalisez la grille tarifaire des zones.',
      'Le compteur « Cash à reverser » totalise automatiquement les commandes non soldées confiées à chaque livreur.',
      'Lorsque le livreur remet l’argent, cliquez sur « Reverser » : la commande est soldée et l’entrée est inscrite en caisse.',
    ],
  },
  {
    id: 'g6',
    section: 'settings',
    sectionLabel: 'Aller aux Paramètres',
    title: 'Sécurité, sauvegardes Cloud & Copie locale',
    summary: 'Protégez votre caisse et sécurisez vos données sur votre appareil et Cloudflare.',
    steps: [
      'Activez le code PIN à 4 chiffres (et la biométrie si votre appareil est compatible) et réglez le verrouillage automatique.',
      'Personnalisez votre photo propriétaire compressée et choisissez l’un des 4 thèmes premium.',
      'Comparez l’état « Cloud vs Copie locale » : utilisez D1 allégé pour synchroniser rapidement, et R2 pour archiver avec toutes les photos.',
      'Cliquez régulièrement sur « Télécharger backup » pour conserver une copie JSON complète dans le dossier Téléchargements.',
    ],
  },
  {
    id: 'g7',
    section: 'assistant',
    sectionLabel: 'Ouvrir Assistant IA',
    title: 'Assistant IA : 3 messages par jour inclus',
    summary: 'Analysez vos ventes, rédigez vos posts Facebook Live et relances MVola.',
    steps: [
      'Chaque boutique bénéficie de 3 messages inclus par jour avec Gemini 3.5 Flash Lite (compteur synchronisé sur Cloudflare D1, remis à zéro à 00h00 heure de Madagascar).',
      'Cochez « Inclure le résumé chiffré de ma boutique » pour obtenir des réponses basées sur vos vrais chiffres (sans transmettre les numéros personnels des clients).',
      'Utilisez le bouton « Copier » sur chaque réponse pour la coller directement sur WhatsApp, Messenger ou Facebook.',
      'Au-delà des 3 messages, utilisez « Copier le résumé + question » pour continuer gratuitement dans Gemini ou ChatGPT.',
    ],
  },
];

export function GuideView({ onNavigate }: GuideViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ARTICLES;
    return ARTICLES.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.steps.some((s) => s.toLowerCase().includes(q)),
    );
  }, [search]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Guide de prise en main
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Démarrez rapidement avec {APP_NAME} : configuration initiale, routine quotidienne et parcours métier essentiels.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher (gros, R2, PIN, Chine...)"
            className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-full focus:outline-none focus:border-[#0F4C3A]"
          />
        </div>
      </div>

      {/* Quick Start 4 steps */}
      {!search.trim() && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Démarrer en 5 minutes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Suivez ces 4 étapes dans l’ordre lors de votre première utilisation.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {QUICK_START.map((item) => (
                <div
                  key={item.step}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <span className="font-mono text-xs font-bold text-[#0F4C3A]">
                      Étape {item.step}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.section)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C3A] hover:underline self-start"
                  >
                    {item.cta}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Routine quotidienne</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Les bons réflexes pour garder une caisse exacte chaque jour.
              </p>
            </div>
            <ul className="space-y-3 text-xs text-slate-700 leading-relaxed">
              {DAILY_ROUTINE.map((line, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0F4C3A] shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Detailed module guides */}
      <div className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Parcours détaillés par module
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((article) => (
            <div
              key={article.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{article.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{article.summary}</p>
                </div>
                <ol className="space-y-2 text-sm text-slate-700 leading-relaxed list-decimal list-inside">
                  {article.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate(article.section)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C3A] hover:underline"
                >
                  {article.sectionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Aucun chapitre ne correspond à « {search} ».
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

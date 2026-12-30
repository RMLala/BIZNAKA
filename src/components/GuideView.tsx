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
    title: 'Configurer boutique, thème & licence',
    detail: 'Activez votre essai 7 jours ou clé licence, puis réglez nom, MVola / Orange / Airtel, l’un des 4 thèmes et le code PIN.',
    section: 'settings',
    cta: 'Ouvrir Paramètres',
  },
  {
    step: '02',
    title: 'Créer catégories, fournisseurs & articles',
    detail: 'Ajoutez vos articles (prix détail, gros, coût, photo compressée) et créez directement une catégorie ou un fournisseur.',
    section: 'products',
    cta: 'Ouvrir Catalogue',
  },
  {
    step: '03',
    title: 'Paramétrer livreurs & zones',
    detail: 'Enregistrez motards Antananarivo, coopératives taxi-brousse et tarifs par zone pour suivre le cash à reverser.',
    section: 'logistics',
    cta: 'Ouvrir Livreurs',
  },
  {
    step: '04',
    title: 'Saisir une vente & imprimer le reçu',
    detail: 'Boutique directe ou réseau social, Détail/Gros, création rapide client/livreur, acompte, solde et reçu imprimable ou HTML.',
    section: 'orders',
    cta: 'Ouvrir Commandes',
  },
];

const DAILY_ROUTINE: string[] = [
  'Matin : consultez le tableau de bord (CA, marge brute, alertes stock, arrivages Chine) et la barre mobile en bas sur téléphone.',
  'Journée : saisissez chaque vente, encaissez un acompte ou le solde complet, puis imprimez ou partagez le reçu.',
  'Erreur de saisie ? Utilisez « Annuler / Rétablir » en haut ou « Restaurer » sur une commande annulée.',
  'Soir : activez « Cash à reverser uniquement » chez les livreurs pour encaisser les motards, puis sauvegardez (Cloud ou JSON).',
];

const ARTICLES: GuideArticle[] = [
  {
    id: 'g1',
    section: 'orders',
    sectionLabel: 'Aller aux Commandes',
    title: 'Ventes, solde, reçus imprimables & annulation',
    summary: 'Création rapide liée, encaissement du solde, reçu PDF/HTML et restauration.',
    steps: [
      'Dans « Nouvelle vente », sélectionnez ou créez directement un nouveau client (« + Nouveau client ») ou un livreur (« + Nouveau livreur »).',
      'Basculez entre Détail et Gros, saisissez un acompte partiel si besoin, puis réglez le reste plus tard via « Encaisser le solde » / « Tout solder ».',
      'Cliquez sur « Imprimer reçu » pour ouvrir l’aperçu : lancez l’impression PDF, téléchargez le reçu (.html) sur Android ou partagez-le en 1 clic.',
      'En cas d’erreur, utilisez « Annuler / Rétablir » dans la barre du haut ou « Restaurer » dans la fiche d’une commande annulée (stock recalculé automatiquement).',
    ],
  },
  {
    id: 'g2',
    section: 'products',
    sectionLabel: 'Aller au Catalogue',
    title: 'Biens physiques, Services & création rapide',
    summary: 'Gérez produits physiques (stock), prestations de service (sans stock) ou les deux en même temps.',
    steps: [
      'Dans Paramètres, choisissez votre type d’activité : Biens physiques, Services / Prestations, ou Biens & Services (mixte).',
      'Dans la fiche d’un article, basculez entre « Bien physique » et « Service / Prestation » : les services n’ont pas de gestion ni d’alerte stock.',
      'Cliquez sur « + Nouvelle catégorie » ou « + Nouveau fournisseur » pour enrichir vos listes sans changer d’écran.',
      'Importez une photo : elle est redimensionnée et compressée (~20–55 Ko) pour fonctionner vite même hors-ligne.',
    ],
  },
  {
    id: 'g3',
    section: 'suppliers',
    sectionLabel: 'Aller aux Fournisseurs',
    title: 'Fournisseurs locaux (Madagascar) & import Chine',
    summary: 'Suivez vos achats locaux en Ariary (MGA) et vos imports CNY/USD avec fret et douane.',
    steps: [
      'Ajoutez vos fournisseurs locaux à Madagascar (MGA) ou vos fournisseurs en Chine (CNY/USD) avec leurs contacts WhatsApp/WeChat.',
      'Filtrez la liste entre Tous, Madagascar et Chine pour retrouver rapidement vos approvisionnements.',
      'Créez un « Nouvel arrivage » (prix devise ou MGA, taux de change, transport/cargo, douane, acompte).',
      'À la réception du colis, cliquez sur « Réceptionner en stock » : quantités et coûts de revient unitaires sont mis à jour automatiquement.',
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
      'Ajoutez, modifiez ou supprimez vos écritures (pub, emballage, loyer, salaires, livreurs) — avec « Annuler / Rétablir » en sécurité.',
      'Dans « Créances » et « Dettes », encaissez les soldes clients ou réglez vos échéances fournisseurs et exportez en CSV.',
    ],
  },
  {
    id: 'g5',
    section: 'logistics',
    sectionLabel: 'Aller aux Livreurs',
    title: 'Livreurs, tournées & filtre Cash à reverser',
    summary: 'Repérez immédiatement l’argent détenu par chaque motard ou taxi-brousse.',
    steps: [
      'Activez « Cash à reverser uniquement » dans Livreurs ou dans Paiements pour n’afficher que les montants non encore reversés en caisse.',
      'Cliquez sur « Reverser » ou « Encaisser » dès que le livreur remet l’argent : la commande est soldée et inscrite en caisse.',
      'Personnalisez librement votre grille tarifaire des zones (Tana centre, périphérie, provinces).',
    ],
  },
  {
    id: 'g6',
    section: 'settings',
    sectionLabel: 'Aller aux Paramètres',
    title: 'PWA, Sauvegarde auto, Langue (FR/MG) & Mises à jour',
    summary: 'Installation facile, protection avant effacement du cache, Malagasy et mises à jour GitHub APK.',
    steps: [
      'Cliquez sur « Installer l’app » en haut de l’écran ou sur le bandeau d’accueil pour installer BIZNAKA sur Android, iPhone ou ordinateur.',
      'Activez « Sauvegarde automatique à l’ouverture » (Cloudflare D1) et téléchargez régulièrement un backup JSON avant d’effacer le cache du navigateur ou de changer de navigateur / téléphone.',
      'Basculez entre Français (FR) et Malagasy (MG) depuis la barre du haut ou les Paramètres (les termes techniques comme Cloudflare, MVola, CSV, JSON restent inchangés).',
      'Dans « Mises à jour (Web & Android APK) », vérifiez les nouvelles versions publiées sur GitHub Releases et téléchargez l’APK signé en 1 clic.',
      'Choisissez votre thème (Émeraude, Obsidienne Or, Indigo, Terracotta) et configurez votre code PIN à 4 chiffres + biométrie.',
    ],
  },
  {
    id: 'g7',
    section: 'assistant',
    sectionLabel: 'Ouvrir Assistant IA',
    title: 'Assistant IA : 3 msg/jour ou clé Google AI Studio',
    summary: 'Utilisez le quota inclus ou branchez votre clé API personnelle gratuite en 2 minutes.',
    steps: [
      'Chaque appareil dispose par défaut de 3 messages inclus par jour avec Gemini 3.5 Flash Lite (compteur réinitialisé à 00h00 heure de Madagascar).',
      'Pour ne plus être limité à 3 messages, ouvrez « Guide & clé » dans Assistant IA, cliquez sur le lien direct Google AI Studio (aistudio.google.com/apikey), connectez-vous avec Gmail, créez une clé (AQ.... ou AIza...) et collez-la.',
      'Cochez « Inclure le résumé chiffré de ma boutique » pour des conseils basés sur vos vrais chiffres (sans numéros personnels des clients).',
      'Copiez les réponses en 1 clic pour WhatsApp / Facebook, ou utilisez « Copier le résumé + question ».',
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
    <div className="space-y-6 sm:space-y-8">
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

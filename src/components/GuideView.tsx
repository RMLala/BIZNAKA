import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Search } from 'lucide-react';
import type { AppLanguage, AppSection } from '../types/biznaka';
import { useI18n } from '../lib/i18n';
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

const QUICK_START_BY_LANG: Record<AppLanguage, QuickStartStep[]> = {
  fr: [
    {
      step: '01',
      title: 'Configurer boutique, thème & licence',
      detail:
        'Activez votre essai 7 jours ou clé licence (expiration visible + rappel 7j avant), puis réglez nom, MVola / Orange / Airtel, thème et code PIN.',
      section: 'settings',
      cta: 'Ouvrir Paramètres',
    },
    {
      step: '02',
      title: 'Créer catégories, fournisseurs & articles',
      detail:
        'Ajoutez vos biens physiques (avec stock) et vos services/prestations (prix détail, gros, coût, photo compressée) sans quitter l’écran.',
      section: 'products',
      cta: 'Ouvrir Catalogue',
    },
    {
      step: '03',
      title: 'Paramétrer livreurs & zones',
      detail:
        'Enregistrez motards Antananarivo, coopératives taxi-brousse et tarifs par zone pour suivre le cash à reverser.',
      section: 'logistics',
      cta: 'Ouvrir Livreurs',
    },
    {
      step: '04',
      title: 'Saisir une vente & imprimer le reçu',
      detail:
        'Boutique directe ou réseau social, Détail/Gros, création rapide client/livreur, acompte, solde et reçu imprimable ou HTML.',
      section: 'orders',
      cta: 'Ouvrir Commandes',
    },
  ],
  mg: [
    {
      step: '01',
      title: 'Amboary ny tranobarotra, loko & licence',
      detail:
        'Ampidiro ny andrana 7 andro na clé licence (hita ny daty fahataperany + fampahatsiahivana 7 andro mialoha), avy eo amboary ny anarana, MVola / Orange / Airtel, loko ary kaody PIN.',
      section: 'settings',
      cta: 'Sokafy Paramètres',
    },
    {
      step: '02',
      title: 'Mamoròna sokajy, mpamatsy & vokatra',
      detail:
        'Ampidiro ny entana azo tsapain-tanana (misy tahiry) sy ny serivisy/asa (vidy antsinjarany, ambongadiny, sarany, sary voafintina) eo no ho eo.',
      section: 'products',
      cta: 'Sokafy Katalaogy',
    },
    {
      step: '03',
      title: 'Omano ny mpitatitra & faritra',
      detail:
        'Soraty ny mpitatitra moto Antananarivo, kaoperativa taxi-brousse ary ny saran-dalana isam-paritra hanarahana ny lelavola tokony haverina.',
      section: 'logistics',
      cta: 'Sokafy Mpitatitra',
    },
    {
      step: '04',
      title: 'Soraty ny varotra & printy ny rosia',
      detail:
        'Tranobarotra mivantana na tambajotra, Antsinjarany/Ambongadiny, famoronana haingana mpanjifa/mpitatitra, acompte, famaranana ary rosia azo printina na HTML.',
      section: 'orders',
      cta: 'Sokafy Baiko',
    },
  ],
};

const DAILY_ROUTINE_BY_LANG: Record<AppLanguage, string[]> = {
  fr: [
    'Matin : consultez le tableau de bord (CA, marge brute, alertes stock, arrivages Chine) et touchez (?) sur chaque KPI pour voir sa formule exacte.',
    'Journée : saisissez chaque vente, encaissez un acompte ou le solde complet, puis imprimez ou partagez le reçu.',
    'Erreur de saisie ? Utilisez « Annuler / Rétablir » en haut ou « Restaurer » sur une commande annulée.',
    'Soir : activez « Cash à reverser uniquement » chez les livreurs pour encaisser les motards, puis sauvegardez (Cloudflare D1 ou JSON).',
  ],
  mg: [
    'Maraina : jereo ny Topy maso (CA, tombom-barotra manta, fampitandremana tahiry, entana avy any Sina) ary tsindrio (?) eo amin’ny KPI tsirairay raha hijery ny kajy marina.',
    'Tontolo andro : soraty ny varotra tsirairay, raiso ny acompte na ny ambiny feno, avy eo printy na zarao ny rosia.',
    'Nisy diso ? Ampiasao « Avereno / Avereno atao » etsy ambony na « Avereno velomina » amin’ny baiko nofoanana.',
    'Hariva : velomy « Lelavola mbola tsy voaverina ihany » any amin’ny mpitatitra mba handraisana ny vola, avy eo tahirizo (Cloudflare D1 na JSON).',
  ],
};

const ARTICLES_BY_LANG: Record<AppLanguage, GuideArticle[]> = {
  fr: [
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
      title: 'Trésorerie, créances, dettes & formules KPI',
      summary: 'Pilotez MVola, Orange Money, Airtel Money, Espèces, Banque et comprenez chaque indicateur via son icône (?).',
      steps: [
        'Touchez l’icône (?) sur n’importe quel KPI (CA, marge brute, résultat net, créances, dettes, portefeuilles) pour afficher la formule mathématique exacte.',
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
      title: 'PWA, Sauvegarde auto, Langue (FR/MG), Licence & Mises à jour',
      summary: 'Installation facile, rappel avant expiration, protection avant effacement du cache, Malagasy et mises à jour GitHub APK.',
      steps: [
        'Cliquez sur « Installer l’app » en haut de l’écran ou sur le bandeau d’accueil pour installer BIZNAKA sur Android, iPhone ou ordinateur.',
        'Consultez la date d’expiration exacte de votre licence ou essai dans la barre latérale et dans Paramètres ; une bannière d’alerte apparaît automatiquement 7 jours avant expiration.',
        'Activez « Sauvegarde automatique à l’ouverture » (Cloudflare D1) et téléchargez régulièrement un backup JSON avant d’effacer le cache du navigateur ou de changer de navigateur / téléphone.',
        'Basculez entre Français (FR) et Malagasy (MG) depuis la barre du haut ou les Paramètres (les termes techniques comme Cloudflare, MVola, CSV, JSON restent inchangés).',
        'Dans « Mises à jour (Web & Android APK) », vérifiez les nouvelles versions publiées sur GitHub Releases et téléchargez l’APK signé en 1 clic.',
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
  ],
  mg: [
    {
      id: 'g1',
      section: 'orders',
      sectionLabel: 'Hankany amin’ny Baiko',
      title: 'Varotra, ambim-bola, rosia azo printina & fanafoanana',
      summary: 'Famoronana haingana mifandray, fandraisana ny ambiny, rosia PDF/HTML ary famerenana.',
      steps: [
        'Ao amin’ny « Varotra vaovao », mifidiana na mamorona mivantana mpanjifa (« + Mpanjifa vaovao ») na mpitatitra (« + Mpitatitra vaovao »).',
        'Afaka mifindra eo amin’ny Antsinjarany sy Ambongadiny, mandray acompte, ary mamarana ny ambiny any aoriana amin’ny « Raiso ny ambiny » / « Farano avokoa ».',
        'Tsindrio « Printy ny rosia » raha hijery ny endriny : manaova printy PDF, alao ny rosia (.html) amin’ny Android na zarao amin’ny tsindry 1.',
        'Raha misy hadisoana, ampiasao « Avereno / Avereno atao » eo ambony na « Avereno velomina » ao amin’ny baiko nofoanana (kajiana ho azy ny tahiry).',
      ],
    },
    {
      id: 'g2',
      section: 'products',
      sectionLabel: 'Hankany amin’ny Katalaogy',
      title: 'Entana azo tsapain-tanana, Serivisy & famoronana haingana',
      summary: 'Tantano ny entana misy tahiry, ny serivisy/asa (tsy misy tahiry) na izy roa miaraka.',
      steps: [
        'Ao amin’ny Paramètres, safidio ny karazana asa : Entana azo tsapain-tanana, Serivisy / Asa, na Entana & Serivisy (miaraka).',
        'Ao amin’ny vokatra tsirairay, safidio « Entana » na « Serivisy / Asa » : tsy misy fitantanana na fampitandremana tahiry ny serivisy.',
        'Tsindrio « + Sokajy vaovao » na « + Mpamatsy vaovao » raha hanampy tsy mivoaka ny efijery.',
        'Ampidiro ny sary : hahena ho azy ny habeny (~20–55 Ko) mba handeha haingana na dia tsy misy tambajotra aza.',
      ],
    },
    {
      id: 'g3',
      section: 'suppliers',
      sectionLabel: 'Hankany amin’ny Mpamatsy',
      title: 'Mpamatsy eto an-toerana (Madagasikara) & avy any Sina',
      summary: 'Araho ny fividianana eto an-toerana amin’ny Ariary (MGA) sy ny avy any Sina (CNY/USD) miaraka amin’ny saran-dalana sy fadintseranana.',
      steps: [
        'Ampidiro ny mpamatsy eto Madagasikara (MGA) na any Sina (CNY/USD) miaraka amin’ny laharan’izy ireo WhatsApp/WeChat.',
        'Sivano ny lisitra eo amin’ny Rehetra, Madagasikara ary Sina hahitana haingana ny famatsiana.',
        'Mamorona « Entana tonga / baiko vaovao » (vidiny CNY/USD na MGA, tahan’ny sandam-bola, cargo, fadintseranana, acompte).',
        'Rehefa tonga ny entana, tsindrio « Raiso ho tahiry » : havaozina ho azy ny isa sy ny saran’entana isaky ny iray.',
      ],
    },
    {
      id: 'g4',
      section: 'finance',
      sectionLabel: 'Hankany amin’ny Vola & Kazy',
      title: 'Tahirim-bola, trosan’ny mpanjifa, trosa amin’ny mpamatsy & kajy KPI',
      summary: 'Tantano ny MVola, Orange Money, Airtel Money, Lelavola, Banky ary fantaro ny kajy ao amin’ny marika (?).',
      steps: [
        'Tsindrio ny marika (?) eo amin’ny KPI tsirairay (CA, tombom-barotra manta, vokatra madio, trosa, kaonty) raha hijery ny raikipohy marina.',
        'Jereo ny vola tena misy isaky ny kaonty ary sivano araka ny vanim-potoana, kaonty na fidirana/fivoahana.',
        'Ampio, ovay na fafao ny fivezivezen’ny vola (dokam-barotra, fonosana, hofan-trano, karama, mpitatitra) miaraka amin’ny « Avereno / Avereno atao ».',
        'Ao amin’ny « Trosa ho raisina » sy « Trosa tokony haloana », raiso ny ambiny na aloavy ny mpamatsy ary alao amin’ny CSV.',
      ],
    },
    {
      id: 'g5',
      section: 'logistics',
      sectionLabel: 'Hankany amin’ny Mpitatitra',
      title: 'Mpitatitra, fandehanana & sivana Lelavola mbola tsy voaverina',
      summary: 'Fantaro avy hatrany ny vola mbola tazonin’ny mpitatitra moto na taxi-brousse tsirairay.',
      steps: [
        'Velomy ny « Lelavola mbola tsy voaverina ihany » ao amin’ny Mpitatitra na Fandoavam-bola mba hampiseho ny vola mbola tsy niditra tao amin’ny kazy.',
        'Tsindrio « Avereno ao anaty kazy » na « Raiso » raha vao manome ny vola ny mpitatitra : voamarika ho voaloa ny baiko ary miditra ao anaty kazy.',
        'Ampifanaraho malalaka ny saran-dalana isam-paritra (Tana afovoany, manodidina, faritany).',
      ],
    },
    {
      id: 'g6',
      section: 'settings',
      sectionLabel: 'Hankany amin’ny Paramètres',
      title: 'PWA, Fitahirizana ho azy, Teny (FR/MG), Licence & Fanavaozana',
      summary: 'Fametrahana mora, fampahatsiahivana alohan’ny fahataperan’ny licence, fiarovana mialoha ny famafana cache ary fanavaozana GitHub APK.',
      steps: [
        'Tsindrio « Apetraho ny app » etsy ambony na eo amin’ny fandraisana mba hametrahana ny BIZNAKA amin’ny Android, iPhone na solosaina.',
        'Jereo ao amin’ny menu sy Paramètres ny daty marina fahataperan’ny licence na andrana ; miseho ho azy ny fampahatsiahivana 7 andro mialoha.',
        'Velomy « Fitahirizana ho azy rehefa misokatra » (Cloudflare D1) ary misintona backup JSON matetika alohan’ny hamafana cache na hanovana navigateur / telefaonina.',
        'Mifindrà eo amin’ny Français (FR) sy Malagasy (MG) avy etsy ambony na Paramètres (ny teny teknika toy ny Cloudflare, MVola, CSV, JSON dia tazonina tsy adika).',
        'Ao amin’ny « Fanavaozana (Web & Android APK) », jereo ny kinova vaovao ao amin’ny GitHub Releases ary misintona APK voasonia amin’ny tsindry 1.',
      ],
    },
    {
      id: 'g7',
      section: 'assistant',
      sectionLabel: 'Sokafy Mpanampy IA',
      title: 'Mpanampy IA : 3 hafatra/andro na clé Google AI Studio',
      summary: 'Ampiasao ny fetra tafiditra na ampidiro ny clé API manokana maimaim-poana ao anatin’ny 2 minitra.',
      steps: [
        'Ny fitaovana tsirairay dia manana 3 hafatra maimaim-poana isan’andro miaraka amin’ny Gemini 3.5 Flash Lite (averina amin’ny 00h00 ora Madagasikara).',
        'Raha te hiala amin’ny fetra 3 hafatra/andro, sokafy « Torolalana & clé » ao amin’ny Mpanampy IA, tsindrio Google AI Studio (aistudio.google.com/apikey), midira amin’ny Gmail, mamorona clé (AQ.... na AIza...) dia apetaho.',
        'Mariho « Ampidiro ny famintinana tarehimariky ny tranobarotro » mba hahazoana torohevitra mifanaraka amin’ny tena zava-misy (tsy alefa ny laharan’ny mpanjifa).',
        'Adikao amin’ny tsindry 1 ho an’ny WhatsApp / Facebook ny valinteny, na ampiasao « Adikao ny famintinana + fanontaniana ».',
      ],
    },
  ],
};

export function GuideView({ onNavigate }: GuideViewProps) {
  const { lang, pick } = useI18n();
  const [search, setSearch] = useState('');

  const quickStart = QUICK_START_BY_LANG[lang];
  const dailyRoutine = DAILY_ROUTINE_BY_LANG[lang];
  const articles = ARTICLES_BY_LANG[lang];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.steps.some((s) => s.toLowerCase().includes(q)),
    );
  }, [search, articles]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {pick('Guide de prise en main', 'Torolalana fampiasana')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {pick(
              `Démarrez rapidement avec ${APP_NAME} : configuration initiale, routine quotidienne et parcours métier essentiels.`,
              `Manomboha haingana amin’ny ${APP_NAME} : fanamboarana voalohany, fomba fiasa isan’andro ary fampiasana isan-tsokajy.`,
            )}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pick(
              'Rechercher (gros, R2, PIN, Chine...)',
              'Hitady (ambongadiny, R2, PIN, Sina...)',
            )}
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
                {pick('Démarrer en 5 minutes', 'Hanomboka ao anatin’ny 5 minitra')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {pick(
                  'Suivez ces 4 étapes dans l’ordre lors de votre première utilisation.',
                  'Araho araka ny filaharany ireo dingana 4 ireo amin’ny fampiasana voalohany.',
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {quickStart.map((item) => (
                <div
                  key={item.step}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <span className="font-mono text-xs font-bold text-[#0F4C3A]">
                      {pick('Étape', 'Dingana')} {item.step}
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
              <h2 className="text-base font-semibold text-slate-900">
                {pick('Routine quotidienne', 'Fomba fiasa isan’andro')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {pick(
                  'Les bons réflexes pour garder une caisse exacte chaque jour.',
                  'Ny fahazarana tsara hitazonana kazy marina isan’andro.',
                )}
              </p>
            </div>
            <ul className="space-y-3 text-xs text-slate-700 leading-relaxed">
              {dailyRoutine.map((line, i) => (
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
          {pick('Parcours détaillés par module', 'Torolalana amin’ny antsipiriany isaky ny fizarana')}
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
              {pick(
                `Aucun chapitre ne correspond à « ${search} ».`,
                `Tsy misy toko mifanaraka amin’ny « ${search} ».`,
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

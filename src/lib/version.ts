export const APP_NAME = 'BIZNAKA Premium';
export const APP_VERSION = '2.5.2';
export const APP_BUILD_DATE = '31/12/2026';
export const APP_VERSION_LABEL = `${APP_NAME} v${APP_VERSION} Build ${APP_BUILD_DATE}`;

export const APP_OWNER = 'AppForge Studio';
export const APP_SUPPORT_EMAIL = 'lalainaadclick@gmail.com';
export const APP_COPYRIGHT_YEAR = '2026';

export interface VersionChangelogEntry {
  version: string;
  date: string;
  titleFr: string;
  titleMg: string;
  changesFr: string[];
  changesMg: string[];
}

export const VERSION_HISTORY: VersionChangelogEntry[] = [
  {
    version: '2.5.2',
    date: '31/12/2026',
    titleFr: 'Mises à jour simplifiées & section À propos',
    titleMg: 'Fanavaozana tsotsotra & fizarana Momba ny app',
    changesFr: [
      'Suppression complète des liens vers le dépôt externe dans la vérification des mises à jour.',
      'Détails de mise à jour dépliables à la demande avant téléchargement.',
      'Ajout de la fiche À propos (description, version, propriétaire AppForge Studio, support, droits réservés) et historique des versions dépliable.',
    ],
    changesMg: [
      'Nesorina tanteraka ny rohy makany amin’ny toerana ivelany ao amin’ny fanamarinana fanavaozana.',
      'Azo sokafana raha tiana ny antsipirian’ny fanavaozana alohan’ny hakana azy.',
      'Nampiana fizarana Momba ny app (famaritana, dika, tompony AppForge Studio, fanohanana, zo rehetra voaaro) ary tantaran’ny dika azo sokafana.',
    ],
  },
  {
    version: '2.5.1',
    date: '31/12/2026',
    titleFr: 'Interface de mise à jour épurée & releases automatiques',
    titleMg: 'Fanamarinana fanavaozana madio & fandefasana mandeha ho azy',
    changesFr: [
      'Retrait du champ technique de dépôt dans Paramètres.',
      'Automatisation complète de la publication des versions Android.',
    ],
    changesMg: [
      'Nesorina ny saha teknika ao amin’ny Fandrindrana.',
      'Natao mandeha ho azy tanteraka ny famoahana dika Android.',
    ],
  },
  {
    version: '2.5.0',
    date: '30/12/2026',
    titleFr: 'Malagasy intégral, info-bulles KPI & rappel de licence',
    titleMg: 'Tenin-drazana Malagasy feno, raikipikajy KPI & fampahatsiahivana licence',
    changesFr: [
      'Correction de la grille KPI mobile du tableau de bord (plus de bloc vide).',
      'Traduction malgache (MG) complète de tous les écrans, filtres, reçus, Assistant IA et Guide.',
      'Info-bulles interactives (?) affichant la formule exacte sur tous les KPI.',
      'Affichage de la date d’expiration de licence et rappel automatique 7 jours avant.',
      'Bouton d’installation PWA accessible dès l’écran PIN, Licence, barre du haut et Paramètres.',
    ],
    changesMg: [
      'Voahitsy ny lamina KPI amin’ny finday ao amin’ny Topy maso.',
      'Dika malagasy (MG) feno amin’ny efijery rehetra, sivana, rosia, Mpanampy IA ary Torolàlana.',
      'Marika (?) mampiseho ny raikipikajy marina amin’ny KPI rehetra.',
      'Fisehoan’ny daty fahataperan’ny licence sy fampahatsiahivana 7 andro mialoha.',
      'Bokotra fametrahana PWA hita hatrany amin’ny efijery PIN, Licence, bara ambony ary Fandrindrana.',
    ],
  },
  {
    version: '2.4.0',
    date: '29/12/2026',
    titleFr: 'Biens & Services, fournisseurs locaux & PWA',
    titleMg: 'Entana & Serivisy, mpamatsy eto an-toerana & PWA',
    changesFr: [
      'Gestion des activités Biens physiques, Services / Prestations ou mixtes.',
      'Approvisionnements locaux (Madagascar, MGA) en plus de l’import Chine (CNY/USD).',
      'Sauvegarde automatique à l’ouverture vers Cloudflare D1 et alertes de sauvegarde JSON.',
      'Adaptation complète à tous les écrans web et Android avec support biométrique natif.',
    ],
    changesMg: [
      'Fitantanana entana azo tsapain-tanana, serivisy / asa na izy roa miaraka.',
      'Famatsiana eto an-toerana (Madagasikara, MGA) miaraka amin’ny avy any Sina (CNY/USD).',
      'Fitahirizana mandeha ho azy rehefa misokatra any amin’ny Cloudflare D1 sy fampitandremana JSON.',
      'Fandrindrana amin’ny efijery rehetra web sy Android miaraka amin’ny biométrie.',
    ],
  },
];

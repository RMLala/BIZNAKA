import { createContext, useContext, type ReactNode } from 'react';
import type { AppLanguage } from '../types/biznaka';

export type { AppLanguage };

const TRANSLATIONS = {
  fr: {
    // Navigation
    nav_dashboard: 'Tableau de bord',
    nav_orders: 'Commandes',
    nav_products: 'Catalogue & stock',
    nav_customers: 'Clients',
    nav_suppliers: 'Fournisseurs & achats',
    nav_finance: 'Trésorerie & dettes',
    nav_logistics: 'Livreurs & tournées',
    nav_assistant: 'Assistant IA',
    nav_settings: 'Paramètres & Cloud',
    nav_guide: 'Guide utilisateur',
    nav_mobile_dashboard: 'Tableau',
    nav_mobile_orders: 'Commandes',
    nav_mobile_products: 'Catalogue',
    nav_mobile_finance: 'Tréso',
    nav_mobile_more: 'Plus',

    // Header & common actions
    action_undo: 'Annuler',
    action_redo: 'Rétablir',
    action_lock: 'Verrouiller l’application',
    action_guide: 'Guide',
    action_save: 'Enregistrer',
    action_cancel: 'Annuler',
    action_close: 'Fermer',
    action_delete: 'Supprimer',
    action_edit: 'Modifier',
    action_add: 'Ajouter',
    action_confirm: 'Confirmer',
    action_search: 'Rechercher…',
    action_export_csv: 'Exporter CSV',
    action_print: 'Imprimer',
    action_understood: 'Compris',
    action_open_menu: 'Ouvrir le menu',
    action_close_menu: 'Fermer le menu',

    // PWA Install & Banner
    pwa_install_btn: 'Installer l’app',
    pwa_install_short: 'Installer',
    pwa_banner_title: 'Installer BIZNAKA sur votre appareil',
    pwa_banner_desc:
      'Ouvrez votre boutique en un seul clic depuis votre écran d’accueil, même sans connexion internet.',
    pwa_banner_later: 'Plus tard',
    pwa_modal_title: 'Installer BIZNAKA Premium (PWA)',
    pwa_modal_subtitle:
      'Ajoutez l’application sur votre écran d’accueil ou votre bureau pour un accès rapide et hors ligne.',
    pwa_ready_badge: 'PWA prête : manifeste et mode hors ligne actifs.',
    pwa_embedded_note:
      'Aperçu intégré détecté : Chrome et Safari bloquent la fenêtre d’installation automatique dans un cadre intégré. Ouvrez l’application directement dans un nouvel onglet de votre navigateur pour l’installer en un clic.',
    pwa_android_title: 'Android (Chrome)',
    pwa_ios_title: 'iPhone / iPad (Safari)',
    pwa_desktop_title: 'Ordinateur (Chrome / Edge)',

    // Offline & Read-only
    offline_banner: 'Mode hors-ligne — les données locales restent disponibles',
    readonly_expired: 'Licence expirée',
    readonly_revoked: 'Licence révoquée',
    readonly_inactive: 'Licence non activée',
    readonly_desc: 'Mode consultation & sauvegarde uniquement (exports CSV et JSON autorisés).',
    readonly_cta: 'Activer une licence',

    // Backup warnings
    backup_warn_title: 'Pensez à sauvegarder vos données',
    backup_warn_desc:
      'Si vous effacez le cache du navigateur, changez de navigateur ou de téléphone, vos données locales seront perdues sans sauvegarde Cloud (D1/R2) ou fichier JSON.',
    backup_auto_label: 'Sauvegarde automatique à l’ouverture',
    backup_auto_desc:
      'Envoie automatiquement vos données vers Cloudflare D1 à chaque ouverture si votre licence Cloud est active.',
    backup_export_now: 'Sauvegarder JSON',
    backup_never_done: 'Aucune sauvegarde JSON récente enregistrée sur cet appareil.',
    backup_last_export: 'Dernière sauvegarde JSON :',
    backup_last_cloud: 'Dernière synchro Cloud :',

    // Dashboard
    dash_title: 'Tableau de bord financier',
    dash_new_sale: 'Nouvelle vente',
    dash_kpi_ca: 'Chiffre d’affaires',
    dash_kpi_cogs: 'Coût de revient',
    dash_kpi_margin: 'Marge brute',
    dash_kpi_expenses: 'Dépenses exploit.',
    dash_kpi_net: 'Résultat net estimé',
    dash_kpi_cash: 'Trésorerie dispo',
    dash_kpi_receivables: 'Créances clients',
    dash_kpi_debts: 'Dettes fournisseurs',
    dash_kpi_courier_cash: 'Cash chez livreurs',
    dash_kpi_transit: 'Achats en cours / transit',
    dash_kpi_stock_alerts: 'Alertes stock',
    dash_sale_count: 'vente(s)',
    dash_avg: 'moy.',
    dash_collected: 'Encaissé',
    dash_goods_sold: 'Biens & prestations vendus',
    dash_rate: 'Taux',
    dash_expenses_sub: 'Pub, loyer, livreurs, sacs',
    dash_profitability: 'Rentabilité',
    dash_lots: 'lot(s)',
    dash_items: 'article(s)',
    dash_chart_title: 'Ventes, coût de revient & marge brute',
    dash_chart_sub: 'Comparatif en Ariary',
    dash_retail_vs_wholesale: 'Détail vs Gros',
    dash_retail: 'Détail',
    dash_wholesale: 'Gros',
    dash_goods_vs_services: 'Biens vs Services',
    dash_goods: 'Biens',
    dash_services: 'Services',
    dash_by_channel: 'Performance par canal',
    dash_recent_orders: 'Dernières commandes',
    dash_see_all: 'Tout voir',
    dash_no_orders: 'Aucune commande sur cette période.',

    // Business activity & item types
    activity_title: 'Type d’activité',
    activity_biens: 'Biens physiques',
    activity_services: 'Services / Prestations',
    activity_mixte: 'Biens & Services',
    item_bien: 'Bien physique',
    item_service: 'Service / Prestation',
    supplier_local: 'Fournisseur local (MG)',
    supplier_china: 'Import Chine',
    supplier_other: 'Autre import',

    // Language
    lang_label: 'Langue de l’interface',
    lang_fr: 'Français',
    lang_mg: 'Malagasy',

    // Updates (GitHub / PWA)
    update_title: 'Mises à jour (Web & Android APK)',
    update_current: 'Version actuelle :',
    update_check_btn: 'Vérifier les mises à jour',
    update_checking: 'Vérification…',
    update_up_to_date: 'Vous utilisez déjà la dernière version disponible.',
    update_available_title: 'Nouvelle mise à jour disponible',
    update_download_apk: 'Télécharger la mise à jour',
    update_details_show: 'Voir les détails de la mise à jour',
    update_details_hide: 'Masquer les détails',
    update_apk_pending: 'Le fichier de mise à jour est en cours de préparation. Réessayez dans quelques instants.',
    update_pwa_reload: 'Mettre à jour la PWA',
    update_banner_android: 'Nouvelle version Android disponible :',
    update_not_found: 'Aucune nouvelle mise à jour disponible pour le moment.',
    update_error: 'Impossible de vérifier les mises à jour (vérifiez votre connexion internet).',

    // Settings sections
    settings_title: 'Paramètres, sécurité & Cloud',
    settings_theme_title: 'Thème visuel de l’application',
    settings_profile_title: 'Profil boutique & coordonnées',
    settings_security_title: 'Verrouillage PIN & biométrie',
    settings_cloud_title: 'Licence & Cloud Cloudflare',
    settings_backup_title: 'Sauvegarde dans Téléchargements (JSON)',
    settings_demo_title: 'Données d’exemple',

    // LockScreen / LicenseGate
    lock_title: 'Application verrouillée',
    lock_pin_placeholder: 'Code PIN à 4 chiffres',
    lock_unlock: 'Déverrouiller',
    lock_bio: 'Déverrouiller par empreinte / visage',
    gate_title: 'Activation de licence requise',
    gate_trial_btn: 'Démarrer l’essai gratuit 7 jours',
    gate_activate_btn: 'Activer ma licence',
    gate_readonly_btn: 'Continuer en lecture seule',
  },
  mg: {
    // Navigation (natural Malagasy, keeping technical terms intact)
    nav_dashboard: 'Topy maso',
    nav_orders: 'Baiko',
    nav_products: 'Vokatra & tahiry',
    nav_customers: 'Mpanjifa',
    nav_suppliers: 'Mpamatsy & fividianana',
    nav_finance: 'Vola & trosa',
    nav_logistics: 'Mpitatitra & fanaterana',
    nav_assistant: 'Mpanampy IA',
    nav_settings: 'Fandrindrana & Cloud',
    nav_guide: 'Torolàlana',
    nav_mobile_dashboard: 'Topy maso',
    nav_mobile_orders: 'Baiko',
    nav_mobile_products: 'Vokatra',
    nav_mobile_finance: 'Vola',
    nav_mobile_more: 'Hafa',

    // Header & common actions
    action_undo: 'Averina',
    action_redo: 'Averina indray',
    action_lock: 'Hidio ny fampiharana',
    action_guide: 'Torolàlana',
    action_save: 'Tehirizo',
    action_cancel: 'Ajanòny',
    action_close: 'Hidio',
    action_delete: 'Fafao',
    action_edit: 'Ovaoy',
    action_add: 'Ampio',
    action_confirm: 'Hamafiso',
    action_search: 'Karohy…',
    action_export_csv: 'Hamoaka CSV',
    action_print: 'Atonta printy',
    action_understood: 'Azoko',
    action_open_menu: 'Sokafy ny menu',
    action_close_menu: 'Hidio ny menu',

    // PWA Install & Banner
    pwa_install_btn: 'Apetraho ny app',
    pwa_install_short: 'Apetraho',
    pwa_banner_title: 'Apetraho eo amin’ny fitaovanao ny BIZNAKA',
    pwa_banner_desc:
      'Sokafy amin’ny tsindry iray avy eo amin’ny efijery fandraisana ny tranobarotrao, na dia tsy misy internet aza.',
    pwa_banner_later: 'Aorian’izay',
    pwa_modal_title: 'Apetraho ny BIZNAKA Premium (PWA)',
    pwa_modal_subtitle:
      'Ampio eo amin’ny efijery fandraisana na ny solosaina ny fampiharana mba hampiasaina haingana sy tsy mila internet.',
    pwa_ready_badge: 'Vonona ny PWA : manifeste sy fiasa tsy misy internet mandeha.',
    pwa_embedded_note:
      'Topi-maso tafiditra (aperçu intégré) no misy eto : sakanan’ny Chrome sy Safari ny fametrahana mandeha ho azy. Sokafy mivantana amin’ny navigateur vaovao ny rohy mba hametrahana azy amin’ny tsindry iray.',
    pwa_android_title: 'Android (Chrome)',
    pwa_ios_title: 'iPhone / iPad (Safari)',
    pwa_desktop_title: 'Solosaina (Chrome / Edge)',

    // Offline & Read-only
    offline_banner: 'Tsy misy internet — azo ampiasaina ihany ny angona eto an-toerana',
    readonly_expired: 'Tapitra ny fe-potoana licence',
    readonly_revoked: 'Nofoanana ny licence',
    readonly_inactive: 'Tsy mbola navitrika ny licence',
    readonly_desc: 'Fijerena sy fitahirizana ihany no azo atao (export CSV sy JSON mandeha).',
    readonly_cta: 'Alefaso ny licence',

    // Backup warnings
    backup_warn_title: 'Aza adino ny mitahiry ny angonao',
    backup_warn_desc:
      'Raha mamafa cache navigateur ianao, na manova navigateur na finday, dia mety ho very ny angona eto raha tsy voatahiry amin’ny Cloud (D1/R2) na rakitra JSON.',
    backup_auto_label: 'Fitahirizana mandeha ho azy rehefa misokatra',
    backup_auto_desc:
      'Mandefa ny angonao ho azy any amin’ny Cloudflare D1 isaky ny manokatra raha mavitrika ny licence Cloud.',
    backup_export_now: 'Tehirizo JSON',
    backup_never_done: 'Tsy mbola nisy rakitra JSON voatahiry vao haingana eto.',
    backup_last_export: 'Fitahirizana JSON farany :',
    backup_last_cloud: 'Synchro Cloud farany :',

    // Dashboard
    dash_title: 'Topy maso ara-bola',
    dash_new_sale: 'Varotra vaovao',
    dash_kpi_ca: 'Vola niditra',
    dash_kpi_cogs: 'Vidy fototry ny entana',
    dash_kpi_margin: 'Tombony manta',
    dash_kpi_expenses: 'Fandaniana ankapobeny',
    dash_kpi_net: 'Tombony madio vinavina',
    dash_kpi_cash: 'Vola eo am-pelatanana',
    dash_kpi_receivables: 'Vola tsy voaray (trosa mpanjifa)',
    dash_kpi_debts: 'Trosan’ny mpamatsy',
    dash_kpi_courier_cash: 'Vola any amin’ny mpitatitra',
    dash_kpi_transit: 'Fividianana an-dalana',
    dash_kpi_stock_alerts: 'Fampitandremana tahiry',
    dash_sale_count: 'varotra',
    dash_avg: 'saran.',
    dash_collected: 'Voaray',
    dash_goods_sold: 'Entana sy serivisy lafo',
    dash_rate: 'Taha',
    dash_expenses_sub: 'Dokam-barotra, hofa, mpitatitra, kitapo',
    dash_profitability: 'Tahan-tombony',
    dash_lots: 'entana',
    dash_items: 'singa',
    dash_chart_title: 'Varotra, vidy fototra & tombony manta',
    dash_chart_sub: 'Fampitahana amin’ny Ariary',
    dash_retail_vs_wholesale: 'Antsinjarany vs Ambongadiny',
    dash_retail: 'Antsinjarany',
    dash_wholesale: 'Ambongadiny',
    dash_goods_vs_services: 'Entana vs Serivisy',
    dash_goods: 'Entana',
    dash_services: 'Serivisy',
    dash_by_channel: 'Fivoaran’ny varotra isaky ny fantsona',
    dash_recent_orders: 'Baiko farany',
    dash_see_all: 'Hijery ny rehetra',
    dash_no_orders: 'Tsy misy baiko mandritra io fe-potoana io.',

    // Business activity & item types
    activity_title: 'Karazana asa aman-draharaha',
    activity_biens: 'Varotra entana',
    activity_services: 'Serivisy / Asa atao',
    activity_mixte: 'Entana sy Serivisy',
    item_bien: 'Entana azo tsapain-tanana',
    item_service: 'Serivisy / Asa',
    supplier_local: 'Mpamatsy eto an-toerana (MG)',
    supplier_china: 'Fafarana avy any Sina',
    supplier_other: 'Fafarana hafa',

    // Language
    lang_label: 'Fitenin’ny fampiharana',
    lang_fr: 'Français',
    lang_mg: 'Malagasy',

    // Updates (GitHub / PWA)
    update_title: 'Fanavaozana (Web & Android APK)',
    update_current: 'Dika ankehitriny :',
    update_check_btn: 'Hijery fanavaozana',
    update_checking: 'Manamarina…',
    update_up_to_date: 'Efa ny dika farany no ampiasainao.',
    update_available_title: 'Misy fanavaozana vaovao',
    update_download_apk: 'Alaivo ny fanavaozana',
    update_details_show: 'Hijery ny antsipirian’ny fanavaozana',
    update_details_hide: 'Afeno ny antsipiriany',
    update_apk_pending: 'Mbola eo am-panomanana ny rakitra fanavaozana. Andramo afaka fotoana fohy.',
    update_pwa_reload: 'Havaozy ny PWA',
    update_banner_android: 'Misy dika Android vaovao :',
    update_not_found: 'Tsy mbola misy fanavaozana vaovao amin’izao fotoana izao.',
    update_error: 'Tsy afaka nanamarina fanavaozana (hamarino ny internet).',

    // Settings sections
    settings_title: 'Fandrindrana, fiarovana & Cloud',
    settings_theme_title: 'Endrika sy loko',
    settings_profile_title: 'Mombamomba ny tranobarotra',
    settings_security_title: 'Kaody PIN & biométrie',
    settings_cloud_title: 'Licence & Cloud Cloudflare',
    settings_backup_title: 'Fitahirizana ao amin’ny Téléchargements (JSON)',
    settings_demo_title: 'Angona ohatra',

    // LockScreen / LicenseGate
    lock_title: 'Mihidy ny fampiharana',
    lock_pin_placeholder: 'Kaody PIN isa 4',
    lock_unlock: 'Sokafy',
    lock_bio: 'Sokafy amin’ny dian-tanana / tarehy',
    gate_title: 'Mila mampiditra licence',
    gate_trial_btn: 'Manomboka andrana maimaim-poana 7 andro',
    gate_activate_btn: 'Alefaso ny licence',
    gate_readonly_btn: 'Hijery ihany (tsy afaka manova)',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.fr;

interface I18nContextValue {
  lang: AppLanguage;
  t: (key: TranslationKey) => string;
  pick: <T = string>(fr: T, mg: T) => T;
  setLang?: (lang: AppLanguage) => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'fr',
  t: (key) => TRANSLATIONS.fr[key],
  pick: (fr) => fr,
});

export function I18nProvider({
  lang,
  setLang,
  children,
}: {
  lang: AppLanguage;
  setLang?: (lang: AppLanguage) => void;
  children: ReactNode;
}) {
  const safeLang: AppLanguage = lang === 'mg' ? 'mg' : 'fr';
  const value: I18nContextValue = {
    lang: safeLang,
    setLang,
    t: (key) => TRANSLATIONS[safeLang][key] || TRANSLATIONS.fr[key],
    pick: (fr, mg) => (safeLang === 'mg' ? mg : fr),
  };
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

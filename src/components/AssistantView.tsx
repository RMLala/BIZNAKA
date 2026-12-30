import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import type { AppLanguage, BiznakaState, PaymentMethod } from '../types/biznaka';
import {
  OPERATING_EXPENSE_CATEGORIES,
  formatAr,
  getOrderCostOfGoods,
  getOrderGrossMargin,
  getOrderRemaining,
  getOrderTotal,
  getPaymentMethodLabel,
  getPurchaseLandedTotalAr,
} from '../lib/format';
import { useI18n } from '../lib/i18n';
import { ensureValidCloudToken, loadLicenseSession } from '../lib/storage';
import { KpiInfoTip } from './KpiInfoTip';

interface AiQuotaState {
  dateKey: string;
  used: number;
  limit: number;
  remaining: number;
  resetTimezone: string;
  source?: 'd1' | 'local';
}

interface AssistantViewProps {
  state: BiznakaState;
  onNotify: (message: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

const DEFAULT_MODEL_ID = 'gemini-3.5-flash-lite';
const DEFAULT_DAILY_LIMIT = 3;
const USER_GEMINI_KEY_STORAGE = 'biznaka_client_gemini_api_key_v1';
const AI_STUDIO_APIKEY_URL = 'https://aistudio.google.com/apikey';

function getTodayKeyMadagascarClient(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Indian/Antananarivo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function loadPersonalGeminiKey(): string {
  try {
    return (localStorage.getItem(USER_GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

function savePersonalGeminiKey(key: string) {
  try {
    if (key.trim()) {
      localStorage.setItem(USER_GEMINI_KEY_STORAGE, key.trim());
    } else {
      localStorage.removeItem(USER_GEMINI_KEY_STORAGE);
    }
  } catch {
    // ignore storage restriction
  }
}

function buildDirectSystemInstruction(lang: AppLanguage): string {
  if (lang === 'mg') {
    return [
      'Ianao dia mpanampy ara-barotra tafiditra ao amin’ny BIZNAKA Premium, fampiharana fitantanana e-commerce sy varotra mivantana natao ho an’ny mpivarotra eto Madagasikara.',
      'Valio foana amin’ny teny malagasy mazava, matihanina, mivantana sy azo ampiharina (fandrafetana maivana miaraka amin’ny lohateny fohy sy lisitra misy teboka). Tazomy tsy adika ny teny teknika toy ny MVola, Orange Money, Airtel Money, CSV, JSON, SKU, CNY, USD, Ar, PIN, API, Cloudflare, D1.',
      'Ampifanaraho amin’ny zava-misy eto Madagasikara ny torohevitrao : vola Ariary (Ar), fandoavana MVola / Orange Money / Airtel Money / lelavola / banky, tambajotra Facebook Live, WhatsApp, Instagram, TikTok ary varotra mivantana (antsinjarany sy ambongadiny), fanaterana moto Antananarivo / taxi-brousse any amin’ny faritany, ary famatsiana eto an-toerana na avy any Sina.',
      'Raha misy famintinana tarehimarika avy amin’ny tranobarotra omena, mifantoha tanteraka amin’ireo tarehimarika ireo ary aza mamorona. Raha misy fampahalalana tsy ampy, lazao mazava izany.',
      'Aza mangataka clé API, tenimiafina, na kaody PIN mihitsy.',
    ].join('\n');
  }
  return [
    'Tu es l’assistant commercial intégré à BIZNAKA Premium, une application de gestion e-commerce et vente directe conçue pour les commerçants à Madagascar.',
    'Réponds toujours en français clair, professionnel, concret et directement exploitable (formatage léger avec titres courts et listes à puces).',
    'Adapte tes conseils au contexte malgache : devise en Ariary (Ar), paiements MVola / Orange Money / Airtel Money / espèces / banque, canaux Facebook Live, WhatsApp, Instagram, TikTok et vente directe en boutique (détail et gros), livraisons motards Antananarivo / taxi-brousse provinces, et approvisionnements locaux ou imports Chine (CNY/USD + fret + douane).',
    'Si un résumé chiffré de la boutique est fourni, appuie-toi strictement sur ces chiffres sans rien inventer. Si une information manque, indique-le clairement.',
    'Ne demande jamais de clé API, de mot de passe ou de code PIN.',
  ].join('\n');
}

const QUICK_PROMPTS_BY_LANG: Record<AppLanguage, Array<{ title: string; prompt: string }>> = {
  fr: [
    {
      title: 'Analyser ma rentabilité',
      prompt:
        'Analyse la rentabilité de ma boutique à partir du résumé : chiffre d’affaires, marge brute, dépenses, résultat net, créances et dettes. Donne 3 actions concrètes pour améliorer ma trésorerie cette semaine.',
    },
    {
      title: 'Post Facebook Live',
      prompt:
        'Rédige une annonce Facebook Live engageante et claire pour mes meilleurs articles en stock, avec prix en Ariary, mention détail/gros si applicable, paiement MVola / Orange Money et livraison Tana + provinces.',
    },
    {
      title: 'Relance créance MVola',
      prompt:
        'Rédige un message WhatsApp poli et professionnel pour relancer un client qui a un solde restant à régler par MVola, sans être insistant.',
    },
    {
      title: 'Réponse prix gros / détail',
      prompt:
        'Prépare un modèle de réponse rapide WhatsApp / Messenger pour un client qui demande la différence entre nos prix détail et nos tarifs gros, avec appel à la commande.',
    },
    {
      title: 'Réapprovisionnement Chine',
      prompt:
        'À partir de mes articles en stock faible et de mes arrivages en transit, propose un plan de réapprovisionnement priorisé (local vs import Chine).',
    },
    {
      title: 'Plan journée livreurs',
      prompt:
        'Aide-moi à organiser la tournée du jour : commandes en attente, espèces à faire reverser par les livreurs et points de vigilance.',
    },
  ],
  mg: [
    {
      title: 'Hadihady tombom-barotra',
      prompt:
        'Hadihadio amin’ny antsipiriany ny tombom-barotry ny tranobarotro miainga amin’ny famintinana : vola miditra, tombom-barotra manta, fandaniana, vokatra madio, trosan’ny mpanjifa ary trosa amin’ny mpamatsy. Omeo hetsika 3 mazava hanatsarana ny vola eo an-tanana amin’ity herinandro ity.',
    },
    {
      title: 'Post Facebook Live',
      prompt:
        'Manorata fanambarana Facebook Live manintona sy mazava ho an’ireo vokatra tsara indrindra ao amin’ny tahiry, misy vidiny amin’ny Ariary, vidy antsinjarany / ambongadiny raha misy, fandoavana MVola / Orange Money ary fanaterana eto Tana + faritany.',
    },
    {
      title: 'Fampahatsiahivana trosa MVola',
      prompt:
        'Manorata hafatra WhatsApp mahalala fomba sy matihanina hampahatsiahivana mpanjifa manana ambim-bola mbola tsy voaloa amin’ny MVola, tsy manery loatra.',
    },
    {
      title: 'Valinteny vidy ambongadiny / antsinjarany',
      prompt:
        'Manomàna valinteny haingana WhatsApp / Messenger ho an’ny mpanjifa manontany ny fahasamihafan’ny vidy antsinjarany sy ambongadiny, miaraka amin’ny fanentanana hanafatra.',
    },
    {
      title: 'Famatsiana avy any Sina & eto an-toerana',
      prompt:
        'Miainga amin’ireo entana kely tahiry sy ireo entana an-dalana, manolora drafitra famatsiana araka ny laharam-pahamehana (eto an-toerana vs avy any Sina).',
    },
    {
      title: 'Fandaminana mpitatitra anio',
      prompt:
        'Ampio aho handamina ny fandehanana anio : baiko miandry fanaterana, lelavola tokony haverin’ny mpitatitra ary ny tokony hitandremana.',
    },
  ],
};

function buildShopContextSummary(state: BiznakaState, lang: AppLanguage): string {
  const validOrders = state.orders.filter((o) => o.status !== 'annulee');
  const revenue = validOrders.reduce((s, o) => s + getOrderTotal(o), 0);
  const cogs = validOrders.reduce((s, o) => s + getOrderCostOfGoods(o, state.products), 0);
  const grossMargin = validOrders.reduce((s, o) => s + getOrderGrossMargin(o, state.products), 0);

  const operatingExpenses = state.transactions
    .filter((t) => t.direction === 'out' && OPERATING_EXPENSE_CATEGORIES.includes(t.category))
    .reduce((s, t) => s + t.amountAr, 0);

  const netResult = grossMargin - operatingExpenses;

  const walletBalances: Record<string, number> = {};
  for (const t of state.transactions) {
    walletBalances[t.wallet] =
      (walletBalances[t.wallet] || 0) + (t.direction === 'in' ? t.amountAr : -t.amountAr);
  }
  const totalTreasury = Object.values(walletBalances).reduce((s, v) => s + v, 0);

  const orderReceivables = validOrders.reduce((s, o) => s + getOrderRemaining(o), 0);
  const manualReceivables = state.manualDebts
    .filter((d) => d.kind === 'creance')
    .reduce((s, d) => s + Math.max(0, d.totalAr - d.paidAr), 0);
  const totalReceivables = orderReceivables + manualReceivables;

  const purchaseDebts = state.purchases
    .filter((p) => p.status !== 'annule')
    .reduce((s, p) => s + Math.max(0, getPurchaseLandedTotalAr(p) - (p.amountPaidAr || 0)), 0);
  const manualPayables = state.manualDebts
    .filter((d) => d.kind === 'dette')
    .reduce((s, d) => s + Math.max(0, d.totalAr - d.paidAr), 0);
  const totalDebts = purchaseDebts + manualPayables;

  const wholesaleCount = validOrders.filter((o) => o.saleType === 'gros').length;
  const detailCount = validOrders.length - wholesaleCount;

  const lowStock = state.products.filter((p) => p.itemType !== 'service' && p.stock <= p.minStock);
  const inTransit = state.purchases.filter(
    (p) => p.status === 'commande' || p.status === 'en_transit' || p.status === 'dedouanement',
  );
  const pendingDeliveries = state.orders.filter(
    (o) => o.status === 'nouvelle' || o.status === 'confirmee' || o.status === 'en_livraison',
  );
  const unsettledCod = state.orders
    .filter((o) => o.status !== 'annulee' && !o.courierSettled && getOrderRemaining(o) > 0)
    .reduce((s, o) => s + getOrderRemaining(o), 0);

  if (lang === 'mg') {
    const lines = [
      `Tranobarotra : ${state.settings.shopName} (${state.settings.city})`,
      `Baiko mandeha/voatery : ${validOrders.length} (${detailCount} antsinjarany, ${wholesaleCount} ambongadiny)`,
      `Vola miditra (CA) : ${formatAr(revenue)}`,
      `Saran’ny entana lafo (COGS) : ${formatAr(cogs)}`,
      `Tombom-barotra manta : ${formatAr(grossMargin)} (${revenue > 0 ? Math.round((grossMargin / revenue) * 100) : 0}%)`,
      `Fandaniana fampandehanana : ${formatAr(operatingExpenses)}`,
      `Vokatra madio tombanana : ${formatAr(netResult)}`,
      `Tahirim-bola manontolo : ${formatAr(totalTreasury)}`,
      ...Object.entries(walletBalances).map(
        ([w, v]) => `  - ${getPaymentMethodLabel(w as PaymentMethod, 'mg') || w} : ${formatAr(v)}`,
      ),
      `Trosan’ny mpanjifa ho raisina : ${formatAr(totalReceivables)} (baiko : ${formatAr(orderReceivables)})`,
      `Trosa amin’ny mpamatsy / transit / hafa : ${formatAr(totalDebts)}`,
      `Katalaogy (${state.products.length} singa) :`,
      ...state.products.slice(0, 12).map((p) => {
        const isService = p.itemType === 'service';
        return `  - ${p.name} (${isService ? 'Serivisy' : 'Entana'}) : vidiny ${formatAr(p.priceAr)}${
          p.wholesalePriceAr ? ` (ambongadiny ${formatAr(p.wholesalePriceAr)} manomboka amin’ny ${p.wholesaleMinQty || 5})` : ''
        }, sarany ${formatAr(p.costAr)}${isService ? '' : `, tahiry ${p.stock} (fetra ${p.minStock})`}`;
      }),
      lowStock.length > 0
        ? `Fampitandremana tahiry kely : ${lowStock.map((p) => `${p.name} (${p.stock}/${p.minStock})`).join(', ')}`
        : 'Fampitandremana tahiry kely : tsy misy',
      inTransit.length > 0
        ? `Famatsiana mandeha : ${inTransit
            .map(
              (po) =>
                `${po.reference} (${po.supplierName}, ${po.origin}, sata ${po.status}, ETA ${po.etaDate}, ambiny ${formatAr(
                  Math.max(0, getPurchaseLandedTotalAr(po) - (po.amountPaidAr || 0)),
                )})`,
            )
            .join(' | ')}`
        : 'Famatsiana mandeha : tsy misy',
      `Fanaterana miandry / omanina : baiko ${pendingDeliveries.length}, lelavola / ambiny tsy mbola niverina : ${formatAr(unsettledCod)}`,
    ];
    return lines.join('\n');
  }

  const lines = [
    `Boutique : ${state.settings.shopName} (${state.settings.city})`,
    `Commandes actives/livrées : ${validOrders.length} (${detailCount} détail, ${wholesaleCount} gros)`,
    `Chiffre d'affaires : ${formatAr(revenue)}`,
    `Coût de revient (COGS) : ${formatAr(cogs)}`,
    `Marge brute : ${formatAr(grossMargin)} (${revenue > 0 ? Math.round((grossMargin / revenue) * 100) : 0}%)`,
    `Dépenses d'exploitation : ${formatAr(operatingExpenses)}`,
    `Résultat net estimé : ${formatAr(netResult)}`,
    `Trésorerie totale : ${formatAr(totalTreasury)}`,
    ...Object.entries(walletBalances).map(
      ([w, v]) => `  - ${getPaymentMethodLabel(w as PaymentMethod, 'fr') || w} : ${formatAr(v)}`,
    ),
    `Créances clients à encaisser : ${formatAr(totalReceivables)} (dont commandes : ${formatAr(orderReceivables)})`,
    `Dettes fournisseurs / transit / autres : ${formatAr(totalDebts)}`,
    `Catalogue (${state.products.length} articles) :`,
    ...state.products.slice(0, 12).map((p) => {
      const isService = p.itemType === 'service';
      return `  - ${p.name} (${isService ? 'Service' : 'Bien'}) : prix ${formatAr(p.priceAr)}${
        p.wholesalePriceAr ? ` (gros ${formatAr(p.wholesalePriceAr)} dès ${p.wholesaleMinQty || 5})` : ''
      }, coût ${formatAr(p.costAr)}${isService ? '' : `, stock ${p.stock} (seuil ${p.minStock})`}`;
    }),
    lowStock.length > 0
      ? `Alertes stock faible : ${lowStock.map((p) => `${p.name} (${p.stock}/${p.minStock})`).join(', ')}`
      : 'Alertes stock faible : aucune',
    inTransit.length > 0
      ? `Approvisionnements en cours : ${inTransit
          .map(
            (po) =>
              `${po.reference} (${po.supplierName}, ${po.origin}, statut ${po.status}, ETA ${po.etaDate}, reste dû ${formatAr(
                Math.max(0, getPurchaseLandedTotalAr(po) - (po.amountPaidAr || 0)),
              )})`,
          )
          .join(' | ')}`
      : 'Approvisionnements en cours : aucun',
    `Livraisons en cours / à préparer : ${pendingDeliveries.length} commande(s), espèces / soldes non reversés : ${formatAr(unsettledCod)}`,
  ];

  return lines.join('\n');
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-800">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1.5" />;
        if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
          const clean = line.replace(/^#{1,3}\s+/, '');
          return (
            <p key={idx} className="text-sm font-semibold text-slate-900 pt-1">
              {renderInlineBold(clean)}
            </p>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#0F4C3A] shrink-0" />
              <p className="flex-1 min-w-0">{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</p>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="font-mono text-xs font-semibold text-[#0F4C3A] mt-0.5 shrink-0">
                  {match[1]}
                </span>
                <p className="flex-1 min-w-0">{renderInlineBold(match[2])}</p>
              </div>
            );
          }
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export function AssistantView({ state, onNotify }: AssistantViewProps) {
  const { lang, pick } = useI18n();
  const [includeContext, setIncludeContext] = useState(true);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quota, setQuota] = useState<AiQuotaState>(() => ({
    dateKey: getTodayKeyMadagascarClient(),
    used: 0,
    limit: DEFAULT_DAILY_LIMIT,
    remaining: DEFAULT_DAILY_LIMIT,
    resetTimezone: 'Indian/Antananarivo',
    source: 'local',
  }));

  const [personalApiKey, setPersonalApiKey] = useState<string>(() => loadPersonalGeminiKey());
  const [keyDraft, setKeyDraft] = useState<string>(() => loadPersonalGeminiKey());
  const [showKey, setShowKey] = useState(false);
  const [keyPanelOpen, setKeyPanelOpen] = useState(false);

  const [licenseSession, setLicenseSession] = useState(() => loadLicenseSession());
  const installationId = licenseSession.installationId;
  const cloudToken = licenseSession.cloudToken || '';
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;

    const refreshAssistantState = async () => {
      try {
        const modelsRes = await fetch('/api/ai/models');
        const modelsCt = modelsRes.headers.get('content-type') || '';
        if (!modelsRes.ok || !modelsCt.includes('application/json')) {
          if (active) {
            setBackendAvailable(false);
            setServerConfigured(false);
          }
          return;
        }
        const data = await modelsRes.json().catch(() => null);
        if (!active) return;
        if (!data || !Array.isArray(data.models)) {
          setBackendAvailable(false);
          setServerConfigured(false);
          return;
        }
        setBackendAvailable(true);
        setServerConfigured(Boolean(data.configured));
        if (typeof data.dailyLimit === 'number' && data.dailyLimit > 0) {
          setQuota((prev) => ({
            ...prev,
            limit: data.dailyLimit,
            remaining: Math.max(0, data.dailyLimit - prev.used),
          }));
        }

        let activeToken = cloudToken;
        if (licenseSession.token && licenseSession.cloudEnabled !== false) {
          const ensured = await ensureValidCloudToken(licenseSession);
          if (!active) return;
          if (ensured.session.cloudToken !== licenseSession.cloudToken) {
            setLicenseSession(ensured.session);
          }
          activeToken = ensured.session.cloudToken || '';
        }
        const headers: Record<string, string> = {};
        if (activeToken) {
          headers.Authorization = `Bearer ${activeToken}`;
        }
        const res = await fetch(
          `/api/ai/quota?installationId=${encodeURIComponent(installationId)}`,
          { headers },
        ).catch(() => null);
        const quotaCt = res?.headers.get('content-type') || '';
        const qData =
          res && res.ok && quotaCt.includes('application/json')
            ? await res.json().catch(() => null)
            : null;
        if (active && qData?.quota) {
          setQuota(qData.quota);
        }
      } catch {
        if (active) {
          setBackendAvailable(false);
          setServerConfigured(false);
        }
      }
    };

    refreshAssistantState();

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        const today = getTodayKeyMadagascarClient();
        setQuota((prev) =>
          prev.dateKey && prev.dateKey !== today
            ? { ...prev, dateKey: today, used: 0, remaining: prev.limit }
            : prev,
        );
        refreshAssistantState();
      }
    };

    const rolloverTimer = window.setInterval(() => {
      const today = getTodayKeyMadagascarClient();
      setQuota((prev) => {
        if (prev.dateKey && prev.dateKey !== today) {
          refreshAssistantState();
          return { ...prev, dateKey: today, used: 0, remaining: prev.limit };
        }
        return prev;
      });
    }, 60_000);

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);

    return () => {
      active = false;
      window.clearInterval(rolloverTimer);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('online', handleVisibilityOrOnline);
    };
  }, [installationId, cloudToken, licenseSession]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const shopContextSummary = useMemo(() => buildShopContextSummary(state, lang), [state, lang]);
  const quickPrompts = QUICK_PROMPTS_BY_LANG[lang];
  const hasPersonalKey = personalApiKey.trim().length >= 20;
  const standaloneApkNoServer = backendAvailable === false;
  const quotaExhausted = !hasPersonalKey && !standaloneApkNoServer && quota.remaining <= 0;

  useEffect(() => {
    if (standaloneApkNoServer && !hasPersonalKey) {
      setKeyPanelOpen(true);
    }
  }, [standaloneApkNoServer, hasPersonalKey]);

  const handleSavePersonalKey = () => {
    const trimmed = keyDraft.trim();
    if (!trimmed) {
      setErrorMsg(
        pick(
          'Collez votre clé API Google AI Studio (ex. AQ.... ou AIza...) avant d’enregistrer.',
          'Apetaho ny clé API Google AI Studio (ohatra AQ.... na AIza...) alohan’ny hitahirizana.',
        ),
      );
      return;
    }
    if (trimmed.length < 20 || /\s/.test(trimmed)) {
      setErrorMsg(
        pick(
          'Format invalide : vérifiez que la clé API Google AI Studio est complète (au moins 20 caractères, sans espace).',
          'Endrika tsy mety : hamarino fa feno ny clé API Google AI Studio (farafahakeliny litera/tarehimarika 20, tsy misy elanelana).',
        ),
      );
      return;
    }
    savePersonalGeminiKey(trimmed);
    setPersonalApiKey(trimmed);
    setErrorMsg(null);
    setKeyPanelOpen(false);
    onNotify(
      pick(
        'Clé API Gemini personnelle enregistrée sur cet appareil.',
        'Voatahiry eto amin’ity fitaovana ity ny clé API Gemini manokana.',
      ),
    );
  };

  const handleClearPersonalKey = () => {
    savePersonalGeminiKey('');
    setPersonalApiKey('');
    setKeyDraft('');
    setErrorMsg(null);
    onNotify(
      pick(
        'Clé personnelle supprimée — retour au quota inclus de 3 messages/jour.',
        'Voafafa ny clé manokana — niverina amin’ny fetra 3 hafatra/andro.',
      ),
    );
  };

  const handleCopyAiStudioUrl = async () => {
    try {
      await navigator.clipboard.writeText(AI_STUDIO_APIKEY_URL);
      onNotify(pick('Lien Google AI Studio copié.', 'Voadika ny rohy Google AI Studio.'));
    } catch {
      onNotify(pick('Impossible de copier automatiquement.', 'Tsy afaka nandika ho azy.'));
    }
  };

  const callDirectGeminiWithPersonalKey = async (
    userKey: string,
    trimmed: string,
    nextHistory: Array<{ role: 'user' | 'model'; text: string }>,
    shopContext: string,
  ): Promise<string> => {
    const promptParts: string[] = [];
    if (shopContext) {
      promptParts.push(`=== RÉSUMÉ EN DIRECT DE LA BOUTIQUE ===\n${shopContext}\n=== FIN DU RÉSUMÉ ===`);
    }
    if (nextHistory.length > 0) {
      const transcript = nextHistory
        .map((turn) => `${turn.role === 'user' ? 'Commerçant' : 'Assistant'}: ${turn.text}`)
        .join('\n\n');
      promptParts.push(`Historique récent de la conversation :\n${transcript}`);
    }
    promptParts.push(`Nouvelle demande du commerçant :\n${trimmed}`);

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': userKey,
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL_ID,
        input: promptParts.join('\n\n'),
        system_instruction: buildDirectSystemInstruction(lang),
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (payload as { error?: { message?: string } })?.error?.message ||
        pick(
          `Google AI Studio a renvoyé une erreur (${res.status}).`,
          `Namerina hadisoana i Google AI Studio (${res.status}).`,
        );
      throw new Error(msg);
    }
    if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
      return payload.output_text.trim();
    }
    const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];
    const textBlock = outputs
      .map((o: { text?: string; content?: Array<{ text?: string }> }) => {
        if (typeof o?.text === 'string') return o.text;
        if (Array.isArray(o?.content)) {
          return o.content.map((c) => c?.text || '').join('');
        }
        return '';
      })
      .join('\n')
      .trim();
    if (!textBlock) {
      throw new Error(
        pick('Réponse vide reçue depuis Google AI Studio.', 'Valinteny foana no azo avy amin’ny Google AI Studio.'),
      );
    }
    return textBlock;
  };

  const handleSend = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? input).trim();
    if (!trimmed || loading) return;
    if (quotaExhausted) {
      setErrorMsg(
        pick(
          `Limite quotidienne atteinte (${quota.used} / ${quota.limit} messages inclus aujourd’hui). Revenez à 00h00 (Madagascar) ou ajoutez votre clé API Google AI Studio personnelle ci-dessus.`,
          `Tratran’ny fetra isan’andro (${quota.used} / ${quota.limit} hafatra anio). Miverena amin’ny 00h00 (Madagasikara) na ampidiro ny clé API Google AI Studio manokana etsy ambony.`,
        ),
      );
      return;
    }

    const activeUserKey = personalApiKey.trim();
    if (standaloneApkNoServer && activeUserKey.length < 20) {
      setKeyPanelOpen(true);
      setErrorMsg(
        pick(
          'Sur l’application Android autonome (APK), le quota serveur de 3 messages/jour est réservé à la version Web. Collez votre clé API Google AI Studio gratuite (AQ.... ou AIza...) dans « Guide & clé » ci-dessus pour discuter depuis l’APK.',
          'Amin’ny fampiharana Android (APK), ny fetra 3 hafatra/andro amin’ny serveur dia ho an’ny Web ihany. Apetaho ny clé API Google AI Studio maimaim-poana (AQ.... na AIza...) ao amin’ny « Torolalana & clé » etsy ambony.',
        ),
      );
      return;
    }

    setErrorMsg(null);
    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMessage]);
    if (!promptOverride) setInput('');
    setLoading(true);

    try {
      if (standaloneApkNoServer && activeUserKey.length >= 20) {
        const directText = await callDirectGeminiWithPersonalKey(
          activeUserKey,
          trimmed,
          nextHistory,
          includeContext ? shopContextSummary : '',
        );
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'model',
            text: directText,
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      let activeToken = cloudToken;
      if (licenseSession.token && licenseSession.cloudEnabled !== false) {
        const ensured = await ensureValidCloudToken(licenseSession);
        if (ensured.session.cloudToken !== licenseSession.cloudToken) {
          setLicenseSession(ensured.session);
        }
        activeToken = ensured.session.cloudToken || '';
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activeToken) {
        headers.Authorization = `Bearer ${activeToken}`;
      }
      if (activeUserKey.length >= 20) {
        headers['X-User-Gemini-Key'] = activeUserKey;
      }

      const finalMessage =
        lang === 'mg'
          ? `[Valio amin’ny teny malagasy mazava ary tazomy tsy adika ny teny teknika]\n${trimmed}`
          : trimmed;

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          installationId,
          model: DEFAULT_MODEL_ID,
          message: finalMessage,
          history: nextHistory,
          shopContext: includeContext ? shopContextSummary : '',
        }),
      }).catch(() => null);

      const contentType = response?.headers.get('content-type') || '';
      const isJsonApi = Boolean(response && contentType.includes('application/json'));

      if (!isJsonApi) {
        setBackendAvailable(false);
        if (activeUserKey.length >= 20) {
          const directText = await callDirectGeminiWithPersonalKey(
            activeUserKey,
            trimmed,
            nextHistory,
            includeContext ? shopContextSummary : '',
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `m-${Date.now()}`,
              role: 'model',
              text: directText,
              createdAt: new Date().toISOString(),
            },
          ]);
          return;
        }
        setKeyPanelOpen(true);
        setErrorMsg(
          pick(
            'Sur l’application Android autonome (APK), le quota serveur de 3 messages/jour est réservé à la version Web. Collez votre clé API Google AI Studio gratuite (AQ.... ou AIza...) dans « Guide & clé » ci-dessus pour discuter depuis l’APK.',
            'Amin’ny fampiharana Android (APK), ny fetra 3 hafatra/andro amin’ny serveur dia ho an’ny Web ihany. Apetaho ny clé API Google AI Studio maimaim-poana (AQ.... na AIza...) ao amin’ny « Torolalana & clé » etsy ambony.',
          ),
        );
        return;
      }

      if (!response) {
        setErrorMsg(
          pick(
            'Erreur réseau lors de la connexion au serveur BIZNAKA.',
            'Hadisoana tambajotra teo am-pifandraisana tamin’ny serveur BIZNAKA.',
          ),
        );
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (data?.quota) {
        setQuota(data.quota);
      }
      if (!response.ok || !data?.ok || typeof data.text !== 'string') {
        const msg =
          (typeof data?.message === 'string' && data.message) ||
          pick(
            'Impossible d’obtenir une réponse de l’assistant IA.',
            'Tsy nahazo valiny avy amin’ny Mpanampy IA.',
          );
        setErrorMsg(msg);
        return;
      }

      const aiMessage: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.text,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMessage]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : pick(
              'Erreur réseau lors de la connexion à l’assistant IA.',
              'Hadisoana tambajotra teo am-pifandraisana tamin’ny Mpanampy IA.',
            );
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPromptForExternal = async () => {
    const question =
      input.trim() ||
      pick(
        'Analyse la rentabilité de ma boutique et propose 3 actions prioritaires.',
        'Hadihadio ny tombom-barotry ny tranobarotro ary manolora hetsika 3 laharam-pahamehana.',
      );
    const payload = includeContext
      ? `${shopContextSummary}\n\n${pick('Demande', 'Fangatahana')} :\n${question}`
      : question;
    try {
      await navigator.clipboard.writeText(payload);
      onNotify(
        pick(
          'Prompt complet copié (prêt à coller dans Gemini ou ChatGPT).',
          'Voadika ny fanontaniana feno (azo apetaka ao amin’ny Gemini na ChatGPT).',
        ),
      );
    } catch {
      onNotify(pick('Impossible de copier automatiquement.', 'Tsy afaka nandika ho azy.'));
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      onNotify(
        pick(
          'Réponse copiée (prête pour WhatsApp / Facebook).',
          'Voadika ny valinteny (vonona ho an’ny WhatsApp / Facebook).',
        ),
      );
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 2000);
    } catch {
      onNotify(pick('Impossible de copier automatiquement.', 'Tsy afaka nandika ho azy.'));
    }
  };

  const handleReset = () => {
    setMessages([]);
    setErrorMsg(null);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4 sm:pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#0F4C3A]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {pick('Assistant IA', 'Mpanampy IA')}
            </h1>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            {pick(
              'Conseiller commercial et rédactionnel pour vos ventes sociales, votre boutique directe, vos stocks et vos imports Chine.',
              'Mpanolo-tsaina ara-barotra sy mpanoratra hafatra ho an’ny varotra tambajotra, tranobarotra mivantana, tahiry ary entana avy any Sina.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
            Gemini 3.5 Flash Lite
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {pick('Nouvelle discussion', 'Resaka vaovao')}
            </button>
          )}
        </div>
      </div>

      {/* Shop context toggle + Daily quota (or Personal API Key active) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <Store className="w-4 h-4 text-[#0F4C3A] shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 leading-relaxed">
            <label className="inline-flex items-center gap-2 font-medium text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => setIncludeContext(e.target.checked)}
                className="rounded border-slate-300"
              />
              {pick('Inclure le résumé chiffré de ma boutique', 'Ampidiro ny famintinana tarehimariky ny tranobarotro')}
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
              {pick(
                'Réponses rapides sans transmettre les numéros personnels des clients.',
                'Valinteny haingana nefa tsy mandefa ny laharan-telefaonina manokan’ny mpanjifa.',
              )}
            </p>
          </div>
        </div>

        <div className="shrink-0 w-full lg:w-80 space-y-1.5 border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <span>
                {hasPersonalKey
                  ? pick('Mode clé personnelle', 'Clé manokana')
                  : standaloneApkNoServer
                    ? pick('Mode APK autonome', 'APK mahaleo tena')
                    : pick('Quota inclus du jour', 'Fetra tafiditra anio')}
              </span>
              <KpiInfoTip
                title={pick('Quota Assistant IA', 'Fetra Mpanampy IA')}
                formula={pick(
                  `Quota gratuit réinitialisé chaque jour à 00h00 (Indian/Antananarivo) = ${quota.limit} messages / appareil. Illimité côté BIZNAKA si vous ajoutez votre clé API Google AI Studio gratuite.`,
                  `Fetra maimaim-poana averina isan’andro amin’ny 00h00 (Indian/Antananarivo) = ${quota.limit} hafatra / fitaovana. Tsy misy fetra avy amin’ny BIZNAKA raha mampiditra clé API Google AI Studio maimaim-poana ianao.`,
                )}
              />
            </span>
            {hasPersonalKey ? (
              <span className="font-mono font-semibold text-emerald-700">
                {pick('Clé Google AI Studio active', 'Clé Google AI Studio mandeha')}
              </span>
            ) : standaloneApkNoServer ? (
              <span className="font-mono font-semibold text-amber-700">
                {pick('Clé API requise', 'Mila clé API')}
              </span>
            ) : (
              <span
                className={`font-mono tabular-nums font-semibold ${
                  quotaExhausted ? 'text-rose-700' : 'text-[#0F4C3A]'
                }`}
              >
                {quota.remaining} / {quota.limit}{' '}
                {pick(`disponible${quota.remaining > 1 ? 's' : ''}`, 'mbola azo ampiasaina')}
              </span>
            )}
          </div>
          {!hasPersonalKey && !standaloneApkNoServer && (
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  quotaExhausted ? 'bg-rose-600' : 'bg-[#0F4C3A]'
                }`}
                style={{
                  width: `${Math.min(100, Math.round((quota.used / Math.max(1, quota.limit)) * 100))}%`,
                }}
              />
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            {hasPersonalKey
              ? pick(
                  'Messages non limités par BIZNAKA (selon votre quota Google gratuit).',
                  'Tsy voafetran’ny BIZNAKA ny hafatra (araka ny fetra Google maimaim-poana anao).',
                )
              : standaloneApkNoServer
                ? pick(
                    'Les 3 messages/jour serveur concernent la version Web. Sur APK, collez votre clé Google AI Studio gratuite ci-dessous.',
                    'Ho an’ny Web ihany ny 3 hafatra/andro serveur. Amin’ny APK, apetaho eto ambany ny clé Google AI Studio maimaim-poana.',
                  )
                : pick(
                    `${quota.used} utilisé${quota.used > 1 ? 's' : ''} · Réinit. 00h00 (Madagascar) · ${
                      quota.source === 'd1' ? 'D1' : 'Local'
                    }${serverConfigured === false ? ' · Clé serveur absente' : ''}`,
                    `${quota.used} nampiasaina · Averina 00h00 (Madagasikara) · ${
                      quota.source === 'd1' ? 'D1' : 'Local'
                    }${serverConfigured === false ? ' · Tsy misy clé serveur' : ''}`,
                  )}
          </p>
        </div>
      </div>

      {/* Collapsible Personal Gemini API Key + Google AI Studio Guide */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setKeyPanelOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound className="w-4 h-4 text-[#0F4C3A] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {hasPersonalKey
                  ? pick(
                      'Clé API Gemini personnelle configurée (Google AI Studio)',
                      'Efa voaomana ny clé API Gemini manokana (Google AI Studio)',
                    )
                  : pick(
                      'Ajouter votre propre clé API Gemini (optionnel — gratuit)',
                      'Ampidiro ny clé API Gemini anao manokana (safidy — maimaim-poana)',
                    )}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {hasPersonalKey
                  ? pick(
                      'Cliquez pour modifier, supprimer ou consulter le guide.',
                      'Tsindrio raha hanova, hamafa na hijery ny torolalana.',
                    )
                  : pick(
                      'Utilisez votre propre clé Google AI Studio sans la limite de 3 msg/jour.',
                      'Ampiasao ny clé Google AI Studio anao tsy misy fetra 3 hafatra/andro.',
                    )}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C3A] shrink-0">
            {keyPanelOpen ? pick('Masquer', 'Afeno') : pick('Guide & clé', 'Torolalana & clé')}
            {keyPanelOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {keyPanelOpen && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-200 space-y-4 text-xs">
            {/* Step-by-step exact guide + Direct Google AI Studio link */}
            <div className="p-3.5 rounded-xl bg-[#ECF4F1]/60 border border-[#0F4C3A]/20 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  {pick(
                    'Comment obtenir votre clé API Google AI Studio gratuite (2 min) :',
                    'Fomba hahazoana clé API Google AI Studio maimaim-poana (2 min) :',
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={AI_STUDIO_APIKEY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C]"
                  >
                    {pick('Ouvrir Google AI Studio', 'Sokafy Google AI Studio')}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyAiStudioUrl}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {pick('Copier le lien', 'Adikao ny rohy')}
                  </button>
                </div>
              </div>
              <ol className="space-y-1 text-slate-700 list-decimal list-inside leading-relaxed">
                <li>
                  {pick('Cliquez sur', 'Tsindrio')}{' '}
                  <strong>« {pick('Ouvrir Google AI Studio', 'Sokafy Google AI Studio')} »</strong>{' '}
                  {pick('ci-dessus (lien direct :', 'etsy ambony (rohy mivantana :')}{' '}
                  <span className="font-mono text-[11px] underline">aistudio.google.com/apikey</span>).
                </li>
                <li>
                  {pick('Connectez-vous avec votre compte', 'Midira amin’ny kaontinao')}{' '}
                  <strong>Google / Gmail</strong> {pick('habituel.', 'mahazatra.')}
                </li>
                <li>
                  {pick('Appuyez sur', 'Tsindrio ny')} <strong>« Create API key »</strong>{' '}
                  {pick(
                    '(ou Créer une clé API) puis sélectionnez ou créez un projet.',
                    '(na Hamorona clé API) dia mifidiana na mamorona tetikasa.',
                  )}
                </li>
                <li>
                  {pick(
                    'Copiez la clé générée (elle commence par',
                    'Adikao ny clé vao noforonina (manomboka amin’ny',
                  )}{' '}
                  <span className="font-mono font-semibold">AQ.</span> {pick('ou', 'na')}{' '}
                  <span className="font-mono font-semibold">AIza</span>).
                </li>
                <li>
                  {pick('Collez-la ci-dessous puis appuyez sur', 'Apetaho eto ambany dia tsindrio ny')}{' '}
                  <strong>« {pick('Enregistrer la clé', 'Tehirizo ny clé')} »</strong>.
                </li>
              </ol>
            </div>

            {/* Key input + Save/Delete */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                {pick('Votre clé API Gemini', 'Ny clé API Gemini anao')} (
                <span className="font-mono">AQ....</span> {pick('ou', 'na')}{' '}
                <span className="font-mono">AIza...</span>)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="AQ.... / AIzaSy..."
                    autoComplete="off"
                    className="w-full pl-3 pr-9 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-[#0F4C3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    aria-label={showKey ? pick('Masquer la clé', 'Afeno ny clé') : pick('Afficher la clé', 'Asehoy ny clé')}
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSavePersonalKey}
                    className="px-3.5 py-2 bg-[#0F4C3A] text-white text-xs font-medium rounded-lg hover:bg-[#0B3A2C] whitespace-nowrap"
                  >
                    {pick('Enregistrer la clé', 'Tehirizo ny clé')}
                  </button>
                  {hasPersonalKey && (
                    <button
                      type="button"
                      onClick={handleClearPersonalKey}
                      className="inline-flex items-center gap-1 px-3 py-2 border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium rounded-lg hover:bg-rose-100 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {pick('Supprimer', 'Fafao')}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                {pick(
                  'Stockée uniquement sur cet appareil. Ne la saisissez pas sur un téléphone ou ordinateur partagé.',
                  'Tehirizina eto amin’ity fitaovana ity ihany. Aza ampidirina amin’ny telefaonina na solosaina iombonana.',
                )}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Conversation Card */}
      <div className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[360px] sm:min-h-[480px] overflow-hidden">
        <div className="flex-1 p-3.5 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto max-h-[55dvh] sm:max-h-[60dvh]">
          {messages.length === 0 ? (
            <div className="space-y-6 py-4">
              <div className="max-w-xl">
                <h2 className="text-base font-semibold text-slate-900">
                  {pick('Comment puis-je vous aider aujourd’hui ?', 'Inona no azoko anampiana anao anio ?')}
                </h2>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  {pick(
                    'Choisissez un raccourci ci-dessous ou posez librement une question sur votre boutique, vos prix détail/gros, vos publications Facebook/TikTok ou vos livraisons.',
                    'Mifidiana hitsin-dalana eto ambany na mametraha fanontaniana malalaka momba ny tranobarotrao, ny vidy antsinjarany/ambongadiny, ny famoahana Facebook/TikTok na ny fanaterana.',
                  )}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {quickPrompts.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    disabled={loading || quotaExhausted}
                    onClick={() => handleSend(item.prompt)}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-[#ECF4F1]/60 hover:border-[#0F4C3A]/40 text-left transition-colors space-y-1.5 disabled:opacity-50"
                  >
                    <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] sm:max-w-[72%] bg-[#0F4C3A] text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                    {msg.text}
                  </div>
                ) : (
                  <div className="max-w-[92%] sm:max-w-[84%] bg-slate-50 border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3.5 space-y-2.5">
                    <FormattedReply text={msg.text} />
                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-slate-500">
                        {DEFAULT_MODEL_ID}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F4C3A] hover:underline"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            {pick('Copié', 'Voadika')}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            {pick('Copier', 'Adikao')}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin text-[#0F4C3A]" />
                {pick('Rédaction en cours…', 'Eo am-panoratana…')}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-slate-200 bg-slate-50 p-3 sm:p-4 space-y-2.5"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              disabled={quotaExhausted}
              placeholder={
                quotaExhausted
                  ? pick(
                      `Limite atteinte (${quota.limit}/${quota.limit}). Revenez demain à 00h00 ou copiez votre prompt pour Gemini.`,
                      `Tratran’ny fetra (${quota.limit}/${quota.limit}). Miverena rahampitso amin’ny 00h00 na adikao ny fanontaniana ho an’ny Gemini.`,
                    )
                  : pick(
                      'Posez une question ou demandez un message client / post Facebook Live… (Entrée pour envoyer)',
                      'Mametraha fanontaniana na mangataha hafatra ho an’ny mpanjifa / post Facebook Live… (Entrée handefasana)',
                    )
              }
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-900 focus:outline-none focus:border-[#0F4C3A] resize-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || quotaExhausted || !input.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-xl hover:bg-[#0B3A2C] disabled:opacity-50 shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span className="hidden sm:inline">{pick('Envoyer', 'Alefaso')}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCopyPromptForExternal}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 hover:text-[#0F4C3A]"
            >
              <Copy className="w-3.5 h-3.5" />
              {pick(
                'Copier le résumé + question (pour coller dans Gemini / ChatGPT)',
                'Adikao ny famintinana + fanontaniana (hapetaka ao amin’ny Gemini / ChatGPT)',
              )}
            </button>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {hasPersonalKey
                ? pick('Clé API personnelle active', 'Mandeha ny clé API manokana')
                : standaloneApkNoServer
                  ? pick('Mode APK · Ajoutez votre clé Google AI Studio', 'APK · Ampidiro ny clé Google AI Studio')
                  : pick(
                      `${quota.remaining} message${quota.remaining > 1 ? 's' : ''} restant${quota.remaining > 1 ? 's' : ''} aujourd’hui${quota.source === 'd1' ? ' (D1)' : ''}`,
                      `${quota.remaining} hafatra sisa anio${quota.source === 'd1' ? ' (D1)' : ''}`,
                    )}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}

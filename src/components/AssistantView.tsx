import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Store,
} from 'lucide-react';
import type { BiznakaState } from '../types/biznaka';
import {
  OPERATING_EXPENSE_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  formatAr,
  getOrderCostOfGoods,
  getOrderGrossMargin,
  getOrderRemaining,
  getOrderTotal,
  getPurchaseLandedTotalAr,
} from '../lib/format';
import { loadLicenseSession } from '../lib/storage';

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

const QUICK_PROMPTS = [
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
];

function buildShopContextSummary(state: BiznakaState): string {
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

  const lowStock = state.products.filter((p) => p.stock <= p.minStock);
  const inTransit = state.purchases.filter(
    (p) => p.status === 'commande' || p.status === 'en_transit' || p.status === 'dedouanement',
  );
  const pendingDeliveries = state.orders.filter(
    (o) => o.status === 'nouvelle' || o.status === 'confirmee' || o.status === 'en_livraison',
  );
  const unsettledCod = state.orders
    .filter((o) => o.status !== 'annulee' && !o.courierSettled && getOrderRemaining(o) > 0)
    .reduce((s, o) => s + getOrderRemaining(o), 0);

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
      ([w, v]) =>
        `  - ${PAYMENT_METHOD_LABELS[w as keyof typeof PAYMENT_METHOD_LABELS] || w} : ${formatAr(v)}`,
    ),
    `Créances clients à encaisser : ${formatAr(totalReceivables)} (dont commandes : ${formatAr(orderReceivables)})`,
    `Dettes fournisseurs / transit / autres : ${formatAr(totalDebts)}`,
    `Catalogue (${state.products.length} articles) :`,
    ...state.products.slice(0, 12).map(
      (p) =>
        `  - ${p.name} : prix ${formatAr(p.priceAr)}${p.wholesalePriceAr ? ` (gros ${formatAr(p.wholesalePriceAr)} dès ${p.wholesaleMinQty || 5})` : ''}, coût ${formatAr(p.costAr)}, stock ${p.stock} (seuil ${p.minStock})`,
    ),
    lowStock.length > 0
      ? `Alertes stock faible : ${lowStock.map((p) => `${p.name} (${p.stock}/${p.minStock})`).join(', ')}`
      : 'Alertes stock faible : aucune',
    inTransit.length > 0
      ? `Approvisionnements en cours : ${inTransit.map((po) => `${po.reference} (${po.supplierName}, ${po.origin}, statut ${po.status}, ETA ${po.etaDate}, reste dû ${formatAr(Math.max(0, getPurchaseLandedTotalAr(po) - (po.amountPaidAr || 0)))})`).join(' | ')}`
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
  const [includeContext, setIncludeContext] = useState(true);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quota, setQuota] = useState<AiQuotaState>({
    dateKey: '',
    used: 0,
    limit: DEFAULT_DAILY_LIMIT,
    remaining: DEFAULT_DAILY_LIMIT,
    resetTimezone: 'Indian/Antananarivo',
    source: 'local',
  });

  const licenseSession = useMemo(() => loadLicenseSession(), []);
  const installationId = licenseSession.installationId;
  const cloudToken = licenseSession.cloudToken || '';
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ai/models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setServerConfigured(Boolean(data.configured));
        if (typeof data.dailyLimit === 'number' && data.dailyLimit > 0) {
          setQuota((prev) => ({
            ...prev,
            limit: data.dailyLimit,
            remaining: Math.max(0, data.dailyLimit - prev.used),
          }));
        }
      })
      .catch(() => {
        if (active) setServerConfigured(null);
      });

    const headers: Record<string, string> = {};
    if (cloudToken) {
      headers.Authorization = `Bearer ${cloudToken}`;
    }

    fetch(`/api/ai/quota?installationId=${encodeURIComponent(installationId)}`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.quota) return;
        setQuota(data.quota);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [installationId, cloudToken]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const shopContextSummary = useMemo(() => buildShopContextSummary(state), [state]);
  const quotaExhausted = quota.remaining <= 0;

  const handleSend = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? input).trim();
    if (!trimmed || loading) return;
    if (quotaExhausted) {
      setErrorMsg(
        `Limite quotidienne atteinte (${quota.used} / ${quota.limit} messages inclus aujourd’hui). Le compteur repart à 00h00 (heure de Madagascar).`,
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
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cloudToken) {
        headers.Authorization = `Bearer ${cloudToken}`;
      }

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          installationId,
          model: DEFAULT_MODEL_ID,
          message: trimmed,
          history: nextHistory,
          shopContext: includeContext ? shopContextSummary : '',
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (data?.quota) {
        setQuota(data.quota);
      }
      if (!response.ok || !data?.ok || typeof data.text !== 'string') {
        const msg =
          (typeof data?.message === 'string' && data.message) ||
          'Impossible d’obtenir une réponse de l’assistant IA.';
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
    } catch {
      setErrorMsg('Erreur réseau lors de la connexion au serveur BIZNAKA.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPromptForExternal = async () => {
    const question =
      input.trim() || 'Analyse la rentabilité de ma boutique et propose 3 actions prioritaires.';
    const payload = includeContext
      ? `${shopContextSummary}\n\nDemande :\n${question}`
      : question;
    try {
      await navigator.clipboard.writeText(payload);
      onNotify('Prompt complet copié (prêt à coller dans Gemini ou ChatGPT).');
    } catch {
      onNotify('Impossible de copier automatiquement.');
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      onNotify('Réponse copiée (prête pour WhatsApp / Facebook).');
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 2000);
    } catch {
      onNotify('Impossible de copier automatiquement.');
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
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#0F4C3A]" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Assistant IA</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Conseiller commercial et rédactionnel pour vos ventes sociales, votre boutique directe, vos stocks et vos imports Chine.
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
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Nouvelle discussion
            </button>
          )}
        </div>
      </div>

      {/* Shop context toggle + Daily quota (3/day, D1 synced) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
              Inclure le résumé chiffré de ma boutique
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
              Réponses rapides incluses via BIZNAKA (sans transmettre les numéros personnels des clients).
            </p>
          </div>
        </div>

        <div className="shrink-0 w-full lg:w-72 space-y-1.5 border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700">Quota du jour</span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                quotaExhausted ? 'text-rose-700' : 'text-[#0F4C3A]'
              }`}
            >
              {quota.remaining} / {quota.limit} restants
            </span>
          </div>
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
          <p className="text-[11px] text-slate-500">
            Réinit. 00h00 (Madagascar) ·{' '}
            {quota.source === 'd1' ? 'Stocké sur Cloudflare D1' : 'Compteur local'}
            {serverConfigured === false ? ' · Clé serveur absente' : ''}
          </p>
        </div>
      </div>

      {/* Conversation Card */}
      <div className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[480px] overflow-hidden">
        <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[60vh]">
          {messages.length === 0 ? (
            <div className="space-y-6 py-4">
              <div className="max-w-xl">
                <h2 className="text-base font-semibold text-slate-900">
                  Comment puis-je vous aider aujourd’hui ?
                </h2>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Choisissez un raccourci ci-dessous ou posez librement une question sur votre boutique, vos prix détail/gros, vos publications Facebook/TikTok ou vos livraisons.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {QUICK_PROMPTS.map((item) => (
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
                            Copié
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copier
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
                Rédaction en cours…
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
                  ? `Limite atteinte (${quota.limit}/${quota.limit}). Revenez demain à 00h00 ou copiez votre prompt pour Gemini.`
                  : 'Posez une question ou demandez un message client / post Facebook Live… (Entrée pour envoyer)'
              }
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-900 focus:outline-none focus:border-[#0F4C3A] resize-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || quotaExhausted || !input.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#0F4C3A] text-white text-xs font-medium rounded-xl hover:bg-[#0B3A2C] disabled:opacity-50 shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span className="hidden sm:inline">Envoyer</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCopyPromptForExternal}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 hover:text-[#0F4C3A]"
            >
              <Copy className="w-3.5 h-3.5" />
              Copier le résumé + question (pour coller dans Gemini / ChatGPT)
            </button>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {quota.used} / {quota.limit} utilisés{quota.source === 'd1' ? ' (D1)' : ''}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}

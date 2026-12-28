import type { LogoConceptId } from '../types/biznaka';

export interface LogoConceptMeta {
  id: LogoConceptId;
  name: string;
  subtitle: string;
  recommended?: boolean;
  rationale: string;
  bestFor: string;
  palette: Array<{ name: string; hex: string }>;
}

export const LOGO_CONCEPTS: LogoConceptMeta[] = [
  {
    id: 'ecusson',
    name: 'L’Écusson Commerce',
    subtitle: 'Monogramme B & flèche de croissance',
    recommended: true,
    rationale:
      'Un « B » géométrique épuré traversé par une coupe diagonale dorée évoquant la rapidité d’expédition entre Antananarivo et les provinces.',
    bestFor: 'Identité principale SaaS, application mobile, factures et bannières Facebook.',
    palette: [
      { name: 'Émeraude Malgache', hex: '#0F4C3A' },
      { name: 'Safran Doré', hex: '#C27A14' },
      { name: 'Encre Ardoise', hex: '#0F172A' },
    ],
  },
  {
    id: 'bulle',
    name: 'La Bulle Sociale',
    subtitle: 'Conversation DM & sac boutique',
    rationale:
      'Fusionne l’icône de discussion instantanée (WhatsApp, Messenger, TikTok) avec l’anse d’un sac shopping pour symboliser la vente conversationnelle.',
    bestFor: 'Réseaux sociaux, stickers colis, avatar WhatsApp Business et marketing viral.',
    palette: [
      { name: 'Vert Forêt', hex: '#0B3A2C' },
      { name: 'Menthe Claire', hex: '#DCECE6' },
      { name: 'Ambre Chaud', hex: '#D98A1C' },
    ],
  },
  {
    id: 'lamba',
    name: 'Le Fil d’Or',
    subtitle: 'Géométrie tissée façon lamba',
    rationale:
      'Inspiré de la symétrie textile malgache et des nervures du ravinala, ce sceau en losange apporte une stature éditoriale et haut de gamme.',
    bestFor: 'Boutiques mode, artisanat premium, packaging luxe et présentations B2B.',
    palette: [
      { name: 'Obsidienne', hex: '#0F172A' },
      { name: 'Or Satiné', hex: '#C27A14' },
      { name: 'Pin Profond', hex: '#145844' },
    ],
  },
];

export function getLogoSvgMarkup(
  concept: LogoConceptId,
  variant: 'color' | 'light' | 'dark' = 'color',
  withWordmark = false,
): string {
  const isLight = variant === 'light';
  const isDark = variant === 'dark';

  const primary = isLight ? '#FFFFFF' : isDark ? '#0F172A' : '#0F4C3A';
  const accent = isLight ? '#F0B65A' : isDark ? '#334155' : '#C27A14';
  const inner = isLight ? '#0F4C3A' : '#FFFFFF';
  const textColor = isLight ? '#FFFFFF' : '#0F172A';

  let mark = '';
  if (concept === 'ecusson') {
    mark = `
      <rect x="2" y="2" width="44" height="44" rx="12" fill="${primary}" />
      <path d="M15 12h12.5c4.6 0 7.7 2.6 7.7 6.5 0 2.6-1.4 4.5-3.6 5.4 2.8.8 4.6 3.1 4.6 6.2 0 4.2-3.4 6.9-8.3 6.9H15V12zm6 9.8h5.7c1.9 0 3.1-1 3.1-2.6s-1.2-2.6-3.1-2.6H21v5.2zm0 10.6h6.4c2.1 0 3.4-1.1 3.4-2.9s-1.3-2.9-3.4-2.9H21v5.8z" fill="${inner}" />
      <path d="M31.5 11.5L38 11.5L38 18L31.5 11.5Z" fill="${accent}" />
      <path d="M15 37l21-21" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" opacity="0.92" />
    `;
  } else if (concept === 'bulle') {
    mark = `
      <path d="M14 6h20c5.5 0 10 4.5 10 10v13c0 5.5-4.5 10-10 10H20l-9 6.5c-.9.6-2-.1-2-1.1V37.8C6 35.9 4 32.7 4 29V16C4 10.5 8.5 6 14 6z" fill="${primary}" />
      <path d="M18.5 17.5a5.5 5.5 0 0 1 11 0v1.5h-11v-1.5z" fill="none" stroke="${accent}" stroke-width="2.8" stroke-linecap="round" />
      <rect x="14.5" y="19" width="19" height="13" rx="3.2" fill="${inner}" />
      <circle cx="20.5" cy="24.5" r="1.6" fill="${primary}" />
      <circle cx="27.5" cy="24.5" r="1.6" fill="${accent}" />
    `;
  } else {
    mark = `
      <path d="M24 3l19 21-19 21L5 24 24 3z" fill="${primary}" />
      <path d="M24 10l12 14-12 14-12-14 12-14z" fill="none" stroke="${accent}" stroke-width="2.2" />
      <path d="M19.5 16h6.2c2.9 0 4.8 1.6 4.8 4 0 1.6-.9 2.9-2.3 3.4 1.8.5 2.9 2 2.9 3.9 0 2.7-2.2 4.4-5.2 4.4h-6.4V16zm4.2 6h1.9c1 0 1.6-.5 1.6-1.4s-.6-1.4-1.6-1.4h-1.9V22zm0 6.4h2.2c1.1 0 1.8-.6 1.8-1.6s-.7-1.6-1.8-1.6h-2.2v3.2z" fill="${inner}" />
    `;
  }

  if (!withWordmark) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none">${mark}</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 48" fill="none">
    ${mark}
    <text x="60" y="32" font-family="Bricolage Grotesque, DM Sans, Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="0.04em" fill="${textColor}">BIZNAKA</text>
  </svg>`;
}

export function downloadLogoSvg(
  concept: LogoConceptId,
  variant: 'color' | 'light' | 'dark' = 'color',
  withWordmark = true,
): void {
  const svg = getLogoSvgMarkup(concept, variant, withWordmark);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `biznaka-logo-${concept}${withWordmark ? '-lockup' : '-icon'}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadLogoPng(
  concept: LogoConceptId,
  variant: 'color' | 'light' | 'dark' = 'color',
  withWordmark = true,
): void {
  const width = withWordmark ? 880 : 512;
  const height = withWordmark ? 192 : 512;
  const svg = getLogoSvgMarkup(concept, variant, withWordmark);
  const img = new Image();
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (variant === 'light') {
        ctx.fillStyle = '#0F4C3A';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `biznaka-logo-${concept}${withWordmark ? '-lockup' : '-icon'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

interface BiznakaLogoProps {
  concept?: LogoConceptId;
  variant?: 'color' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

export function BiznakaLogo({
  concept = 'ecusson',
  variant = 'color',
  size = 'md',
  showWordmark = true,
  className = '',
}: BiznakaLogoProps) {
  const sizePx = size === 'sm' ? 28 : size === 'lg' ? 44 : size === 'xl' ? 56 : 34;
  const textClass =
    size === 'sm'
      ? 'text-base'
      : size === 'lg'
        ? 'text-2xl'
        : size === 'xl'
          ? 'text-3xl'
          : 'text-[19px]';

  const isLight = variant === 'light';
  const isDark = variant === 'dark';

  const primary = isLight ? '#FFFFFF' : isDark ? '#0F172A' : '#0F4C3A';
  const accent = isLight ? '#F0B65A' : isDark ? '#334155' : '#C27A14';
  const inner = isLight ? '#0F4C3A' : '#FFFFFF';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={sizePx}
        height={sizePx}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {concept === 'ecusson' && (
          <>
            <rect x="2" y="2" width="44" height="44" rx="12" fill={primary} />
            <path
              d="M15 12h12.5c4.6 0 7.7 2.6 7.7 6.5 0 2.6-1.4 4.5-3.6 5.4 2.8.8 4.6 3.1 4.6 6.2 0 4.2-3.4 6.9-8.3 6.9H15V12zm6 9.8h5.7c1.9 0 3.1-1 3.1-2.6s-1.2-2.6-3.1-2.6H21v5.2zm0 10.6h6.4c2.1 0 3.4-1.1 3.4-2.9s-1.3-2.9-3.4-2.9H21v5.8z"
              fill={inner}
            />
            <path d="M31.5 11.5H38V18L31.5 11.5Z" fill={accent} />
            <path
              d="M15 37l21-21"
              stroke={accent}
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.92"
            />
          </>
        )}
        {concept === 'bulle' && (
          <>
            <path
              d="M14 6h20c5.5 0 10 4.5 10 10v13c0 5.5-4.5 10-10 10H20l-9 6.5c-.9.6-2-.1-2-1.1V37.8C6 35.9 4 32.7 4 29V16C4 10.5 8.5 6 14 6z"
              fill={primary}
            />
            <path
              d="M18.5 17.5a5.5 5.5 0 0 1 11 0v1.5h-11v-1.5z"
              fill="none"
              stroke={accent}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <rect x="14.5" y="19" width="19" height="13" rx="3.2" fill={inner} />
            <circle cx="20.5" cy="24.5" r="1.6" fill={primary} />
            <circle cx="27.5" cy="24.5" r="1.6" fill={accent} />
          </>
        )}
        {concept === 'lamba' && (
          <>
            <path d="M24 3l19 21-19 21L5 24 24 3z" fill={primary} />
            <path
              d="M24 10l12 14-12 14-12-14 12-14z"
              fill="none"
              stroke={accent}
              strokeWidth="2.2"
            />
            <path
              d="M19.5 16h6.2c2.9 0 4.8 1.6 4.8 4 0 1.6-.9 2.9-2.3 3.4 1.8.5 2.9 2 2.9 3.9 0 2.7-2.2 4.4-5.2 4.4h-6.4V16zm4.2 6h1.9c1 0 1.6-.5 1.6-1.4s-.6-1.4-1.6-1.4h-1.9V22zm0 6.4h2.2c1.1 0 1.8-.6 1.8-1.6s-.7-1.6-1.8-1.6h-2.2v3.2z"
              fill={inner}
            />
          </>
        )}
      </svg>
      {showWordmark && (
        <span
          className={`font-display font-bold tracking-[0.04em] leading-none whitespace-nowrap ${textClass} ${
            isLight ? 'text-white' : 'text-[#0F172A]'
          }`}
        >
          BIZNAKA
        </span>
      )}
    </span>
  );
}

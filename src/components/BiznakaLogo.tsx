interface BiznakaLogoProps {
  variant?: 'color' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

/**
 * Logo officiel BIZNAKA Premium — L’Écusson Commerce
 * Monogramme géométrique « B » traversé d’un ruban diagonal doré.
 */
export function BiznakaLogo({
  variant = 'color',
  size = 'md',
  showWordmark = true,
  className = '',
}: BiznakaLogoProps) {
  const sizePx = size === 'sm' ? 28 : size === 'lg' ? 42 : size === 'xl' ? 54 : 34;
  const textClass =
    size === 'sm'
      ? 'text-[15px]'
      : size === 'lg'
        ? 'text-2xl'
        : size === 'xl'
          ? 'text-3xl'
          : 'text-[18px]';

  const isLight = variant === 'light';
  const isDark = variant === 'dark';

  const primary = isLight ? '#FFFFFF' : isDark ? '#0F172A' : 'var(--accent, #0F4C3A)';
  const accent = isLight ? '#F0B65A' : isDark ? '#334155' : 'var(--accent-gold, #C27A14)';
  const inner = isLight ? '#0F4C3A' : isDark ? '#FFFFFF' : 'var(--accent-ink, #FFFFFF)';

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
      </svg>
      {showWordmark && (
        <span className="inline-flex flex-col leading-none text-left">
          <span
            className={`font-display font-bold tracking-[0.04em] leading-none whitespace-nowrap ${textClass} ${
              isLight ? 'text-white' : 'text-[var(--text-primary,#0F172A)]'
            }`}
          >
            BIZNAKA
          </span>
          <span
            className={`font-sans text-[9px] font-semibold uppercase tracking-[0.22em] mt-0.5 ${
              isLight ? 'text-[#F0B65A]' : 'text-[var(--accent-gold,#C27A14)]'
            }`}
          >
            Premium
          </span>
        </span>
      )}
    </span>
  );
}

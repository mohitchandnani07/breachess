interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

export function BrandLogo({ size = 'md', showText = true, subtitle }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className={`${iconSize} shrink-0 relative`}>
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full drop-shadow-[0_0_12px_rgba(34,211,238,0.4)]">
          <defs>
            <linearGradient id="cs-shield-grad" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#00d4ff" />
              <stop offset="50%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
          <path
            d="M32 5L9 14.5V31.5C9 46.2 18.8 59.1 32 62C45.2 59.1 55 46.2 55 31.5V14.5L32 5Z"
            fill="url(#cs-shield-grad)"
            fillOpacity="0.18"
            stroke="url(#cs-shield-grad)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M32 16L18 22V32C18 40.5 23.8 48.2 32 50C40.2 48.2 46 40.5 46 32V22L32 16Z"
            stroke="#22d3ee"
            strokeOpacity="0.7"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="30" r="4.5" fill="#e0f2fe" />
          <path d="M32 34.5V41" stroke="#e0f2fe" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
      {showText && (
        <div className="leading-tight">
          <div className={`${textSize} font-extrabold tracking-tight bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent`}>
            CYBERSHIELD
          </div>
          {subtitle && (
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface ZetaLogoProps {
  size?: number;
  className?: string;
}

export function ZetaLogo({ size = 34, className = '' }: ZetaLogoProps) {
  return (
    <div
      className={`relative inline-flex items-center justify-center overflow-hidden rounded-[10px] shrink-0 ${className}`}
      style={{
        width: size,
        height: size,
        background:
          'linear-gradient(145deg, rgba(24, 42, 48, 0.96) 0%, rgba(6, 12, 16, 0.98) 65%, rgba(16, 30, 34, 0.96) 100%)',
        boxShadow:
          '0 8px 22px -8px rgba(45, 212, 191, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -1px 0 rgba(45, 212, 191, 0.25)',
        border: '1px solid rgba(153, 246, 228, 0.28)',
      }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10"
      >
        <defs>
          <linearGradient id="zetaTopFacet" x1="12" y1="12" x2="52" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#99f6e4" />
            <stop offset="50%" stopColor="#2dd4bf" />
            <stop offset="100%" stopColor="#e4c177" />
          </linearGradient>
          <linearGradient id="zetaDiagFacet" x1="48" y1="16" x2="16" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f0fdfa" />
            <stop offset="32%" stopColor="#2dd4bf" />
            <stop offset="72%" stopColor="#0f766e" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <linearGradient id="zetaBotFacet" x1="14" y1="42" x2="52" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="55%" stopColor="#2dd4bf" />
            <stop offset="100%" stopColor="#e4c177" />
          </linearGradient>
          <linearGradient id="zetaRim" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="45%" stopColor="#5eead4" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#e4c177" stopOpacity="0.32" />
          </linearGradient>
        </defs>

        {/* Subtle faceted hexagon prism frame */}
        <path
          d="M32 6L54 18.5V45.5L32 58L10 45.5V18.5L32 6Z"
          stroke="url(#zetaRim)"
          strokeWidth="1.2"
          fill="rgba(45,212,191,0.03)"
        />

        {/* Top crystalline bar */}
        <path d="M17 17H47L42.5 24.5H17V17Z" fill="url(#zetaTopFacet)" />
        {/* Sharp glossy diagonal slash */}
        <path d="M47 17L24.5 47H15L38 17H47Z" fill="url(#zetaDiagFacet)" />
        {/* Bottom crystalline bar */}
        <path d="M21.5 39.5H47V47H17L21.5 39.5Z" fill="url(#zetaBotFacet)" />
        {/* Specular razor highlight edge */}
        <path d="M17 17H47L39 19.2H17V17Z" fill="#ffffff" fillOpacity="0.45" />
        <path d="M47 17L25 46L23.2 46L44.5 17H47Z" fill="#ffffff" fillOpacity="0.28" />
      </svg>

      {/* Glossy diagonal sheen sweep */}
      <span
        className="animate-logo-sheen pointer-events-none absolute inset-y-0 -left-4 w-5 z-20"
        style={{
          background:
            'linear-gradient(90deg, transparent, rgba(255,255,255,0.34), transparent)',
        }}
      />
    </div>
  );
}

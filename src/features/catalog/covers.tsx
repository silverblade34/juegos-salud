/** Ilustraciones de portada en SVG (sin emojis, escalan a cualquier tamaño). */

type P = { className?: string };

const Frame = ({ id, from, to, children, className }: { id: string; from: string; to: string; children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 320 200" className={className} role="img" aria-hidden preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={from} />
        <stop offset="1" stopColor={to} />
      </linearGradient>
      <radialGradient id={`${id}-glow`} cx="0.75" cy="0.2" r="0.7">
        <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="320" height="200" fill={`url(#${id}-bg)`} />
    <rect width="320" height="200" fill={`url(#${id}-glow)`} />
    {children}
  </svg>
);

export function BoardCover({ className }: P) {
  const tiles = ["#3b82f6", "#8b5cf6", "#3b82f6", "#f59e0b", "#8b5cf6", "#64748b", "#3b82f6", "#f43f5e"];
  return (
    <Frame id="bc" from="#4c0519" to="#1e1b4b" className={className}>
      <g transform="translate(160 112) skewX(-18) scale(1 0.62)">
        <rect x="-118" y="-118" width="236" height="236" rx="18" fill="#0f172a" stroke="#334155" />
        {Array.from({ length: 28 }, (_, i) => {
          const side = Math.floor(i / 7);
          const k = i % 7;
          const pos = [[-104 + k * 30, -104], [106, -104 + k * 30], [106 - k * 30, 106], [-104, 106 - k * 30]][side];
          return <rect key={i} x={pos[0] - 13} y={pos[1] - 13} width="26" height="26" rx="5" fill={tiles[i % 8]} opacity="0.95" />;
        })}
        <circle cx="0" cy="0" r="46" fill="#1e293b" />
      </g>
      <g transform="translate(118 86)">
        <ellipse cx="0" cy="34" rx="16" ry="5" fill="#000" opacity="0.4" />
        <circle cx="0" cy="12" r="20" fill="#e63946" />
        <circle cx="0" cy="12" r="11" fill="#f9a3ad" opacity="0.8" />
      </g>
      <g transform="translate(196 98)">
        <ellipse cx="0" cy="30" rx="14" ry="4" fill="#000" opacity="0.4" />
        <circle cx="0" cy="10" r="18" fill="#e6defa" />
        <g fill="#7b5cc0"><circle cx="-7" cy="6" r="5" /><circle cx="3" cy="2" r="5" /><circle cx="9" cy="10" r="4.5" /></g>
      </g>
      <g transform="translate(250 50) rotate(18)">
        <rect x="-16" y="-16" width="32" height="32" rx="7" fill="#f8fafc" />
        <circle cx="-7" cy="-7" r="3.2" fill="#be123c" /><circle cx="0" cy="0" r="3.2" fill="#be123c" /><circle cx="7" cy="7" r="3.2" fill="#be123c" />
      </g>
    </Frame>
  );
}

export function MicroscopeCover({ className }: P) {
  return (
    <Frame id="mc" from="#042f2e" to="#0c4a6e" className={className}>
      <circle cx="226" cy="96" r="70" fill="#020617" />
      <circle cx="226" cy="96" r="62" fill="#f3e8ea" />
      <g clipPath="url(#mc-clip)">
        {[[200, 70], [250, 64], [262, 112], [214, 128], [188, 104], [240, 140], [280, 84], [176, 140]].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="13" fill="#d77f8d" />
            <circle cx={x} cy={y} r="5.5" fill="#f3cbd1" />
          </g>
        ))}
        <circle cx="228" cy="98" r="20" fill="#ecdbe8" />
        <g fill="#4b2b86"><circle cx="220" cy="92" r="6" /><circle cx="231" cy="88" r="6" /><circle cx="236" cy="100" r="6" /><circle cx="226" cy="106" r="5.5" /></g>
      </g>
      <clipPath id="mc-clip"><circle cx="226" cy="96" r="62" /></clipPath>
      <circle cx="226" cy="96" r="62" fill="none" stroke="#000" strokeOpacity="0.5" strokeWidth="14" />
      <g transform="translate(70 30)" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <rect x="-30" y="140" width="96" height="14" rx="6" fill="#e2e8f0" />
        <path d="M44 140 C66 100 64 54 40 26" stroke="#e2e8f0" strokeWidth="16" />
        <rect x="-14" y="92" width="62" height="7" rx="3" fill="#1e293b" />
        <rect x="6" y="40" width="12" height="44" rx="5" fill="#cbd5e1" transform="rotate(-8 12 62)" />
        <rect x="18" y="6" width="10" height="34" rx="4" fill="#1e293b" transform="rotate(30 23 23)" />
        <circle cx="54" cy="104" r="11" fill="#1e293b" />
      </g>
    </Frame>
  );
}

export function BonesCover({ className }: P) {
  return (
    <Frame id="oc" from="#1c1917" to="#44403c" className={className}>
      <g transform="translate(160 100) rotate(-28)" fill="#f5f0e6" stroke="#d6cbb8" strokeWidth="2">
        <path d="M-90 -6 h180 v12 h-180z" />
        <circle cx="-96" cy="-10" r="14" /><circle cx="-96" cy="10" r="14" />
        <circle cx="96" cy="-10" r="14" /><circle cx="96" cy="10" r="14" />
      </g>
      <g transform="translate(248 56)" fill="none" stroke="#fde68a" strokeWidth="2" opacity="0.9">
        <circle r="10" /><path d="M0 -18v-8M0 18v8M-18 0h-8M18 0h8" />
      </g>
    </Frame>
  );
}

export function QuizCover({ className }: P) {
  return (
    <Frame id="qc" from="#1e1b4b" to="#312e81" className={className}>
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={40 + (i % 2) * 124} y={60 + Math.floor(i / 2) * 58} width="112" height="46" rx="12" fill={["#3b82f6", "#f43f5e", "#f59e0b", "#10b981"][i]} opacity="0.9" />
      ))}
      <rect x="40" y="22" width="236" height="26" rx="8" fill="#fff" opacity="0.14" />
    </Frame>
  );
}

export function CaseCover({ className }: P) {
  return (
    <Frame id="cc" from="#0f172a" to="#134e4a" className={className}>
      <rect x="40" y="40" width="240" height="120" rx="14" fill="#020617" stroke="#1e293b" />
      <path d="M52 110 h50 l10 -30 l14 60 l12 -44 l8 14 h40 l10 -20 l10 20 h70" fill="none" stroke="#2dd4bf" strokeWidth="3" strokeLinejoin="round" />
      <text x="56" y="64" fill="#94a3b8" fontSize="12" fontFamily="monospace">FC 118  PA 86/54  SpO2 91%</text>
    </Frame>
  );
}

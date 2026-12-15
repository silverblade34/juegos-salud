import { useId } from "react";
import { Mascot } from "@/ui/mascot/Mascot";

export type Mood = "neutral" | "happy" | "sad";

export const CHARACTERS = [
  { name: "Pulsito", full: "Pulsito", color: "#f4606f" },
  { name: "Eri", full: "Eri el Eritrocito", color: "#e63946" },
  { name: "Neutro", full: "Neutro el Neutrófilo", color: "#8f7ad0" },
  { name: "Plaqui", full: "Plaqui la Plaqueta", color: "#c065d8" },
  { name: "Linfo", full: "Linfo el Linfocito", color: "#3d8bd6" },
  { name: "Macro", full: "Macro el Macrófago", color: "#14b8a6" },
  { name: "Capi", full: "Capi la Cápsula", color: "#f97316" },
  { name: "Baci", full: "Baci el Bacilo", color: "#eab308" }
] as const;

function Face({ cx, cy, mood }: { cx: number; cy: number; mood: Mood }) {
  const cheeks = (
    <>
      <ellipse cx={cx - 16} cy={cy + 8} rx="4.5" ry="2.8" fill="#ff6b8a" opacity=".5" />
      <ellipse cx={cx + 16} cy={cy + 8} rx="4.5" ry="2.8" fill="#ff6b8a" opacity=".5" />
    </>
  );
  if (mood === "happy") {
    return (
      <>
        {cheeks}
        <path d={`M${cx - 13} ${cy + 1}q4-7 8 0M${cx + 5} ${cy + 1}q4-7 8 0`} stroke="#1a1030" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d={`M${cx - 9} ${cy + 8}q9 15 18 0z`} fill="#5a0a18" />
        <path d={`M${cx - 4} ${cy + 13.5}q4 3 8 0`} fill="#ff7a8a" />
      </>
    );
  }
  const sad = mood === "sad";
  return (
    <>
      {cheeks}
      <g className="mp-char__eyes">
        {[-9, 9].map((d) => (
          <g key={d}>
            <ellipse cx={cx + d} cy={cy} rx="5" ry="6.2" fill="#fff" />
            <circle cx={cx + d + (sad ? 0 : 0.8)} cy={cy + (sad ? 2 : 1)} r="3.2" fill="#1a1030" />
            <circle cx={cx + d + 1.8} cy={cy - 1} r="1.2" fill="#fff" />
          </g>
        ))}
      </g>
      {sad ? (
        <>
          <path d={`M${cx - 6} ${cy + 15}q6-6 12 0`} stroke="#5a0a18" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d={`M${cx - 15} ${cy - 10}l8 3M${cx + 15} ${cy - 10}l-8 3`} stroke="#1a1030" strokeWidth="2.4" strokeLinecap="round" />
          <path d={`M${cx + 13} ${cy + 6}q-3.5 5 0 7.5q3.5-2.5 0-7.5z`} fill="#7cc4ff" />
        </>
      ) : (
        <path d={`M${cx - 7} ${cy + 10}q7 7 14 0`} stroke="#5a0a18" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      )}
    </>
  );
}

const Grad = ({ id, a, b, c }: { id: string; a: string; b: string; c: string }) => (
  <radialGradient id={id} cx=".36" cy=".28" r=".85">
    <stop offset="0" stopColor={a} />
    <stop offset=".55" stopColor={b} />
    <stop offset="1" stopColor={c} />
  </radialGradient>
);
const Feet = ({ c }: { c: string }) => (
  <>
    <ellipse cx="38" cy="102" rx="9" ry="4.5" fill={c} />
    <ellipse cx="62" cy="102" rx="9" ry="4.5" fill={c} />
  </>
);
const Arms = ({ c }: { c: string }) => <path d="M14 64q-9 4-8 14M86 64q9 4 8 14" stroke={c} strokeWidth="5" fill="none" strokeLinecap="round" />;
const Shine = () => <ellipse cx="34" cy="30" rx="10" ry="5" fill="#fff" opacity=".4" transform="rotate(-28 34 30)" />;

/** Personaje de pie: 0 es Pulsito (la mascota), el resto avatares médicos y células. Caja 100×110, pies abajo. */
export function Character({ char, mood = "neutral", className = "" }: { char: number; mood?: Mood; className?: string }) {
  const n = CHARACTERS.length;
  const k = ((char % n) + n) % n;
  if (k === 0) {
    return (
      <span className={`mp-char mp-char--pulsito ${className}`} aria-hidden>
        <Mascot mood={mood === "happy" ? "happy" : mood === "sad" ? "think" : "idle"} title="" size={100} />
      </span>
    );
  }
  return <CellCharacter k={k} mood={mood} className={className} />;
}

/** Avatares celulares y médicos (1..7) */
function CellCharacter({ k, mood, className }: { k: number; mood: Mood; className: string }) {
  const u = useId().replace(/:/g, "");
  let body;
  if (k === 1) {
    body = (
      <>
        <defs>
          <Grad id={u} a="#ff9aa3" b="#e63946" c="#7a0d19" />
          <radialGradient id={`${u}c`}>
            <stop offset="0" stopColor="#ffc2c8" stopOpacity=".95" />
            <stop offset="1" stopColor="#e63946" stopOpacity="0" />
          </radialGradient>
        </defs>
        <Feet c="#8a0f1d" />
        <Arms c="#b81d2e" />
        <circle cx="50" cy="56" r="40" fill={`url(#${u})`} />
        <ellipse cx="50" cy="57" rx="27" ry="24" fill={`url(#${u}c)`} />
        <Shine />
        <Face cx={50} cy={54} mood={mood} />
      </>
    );
  } else if (k === 2) {
    body = (
      <>
        <defs>
          <Grad id={u} a="#ffffff" b="#e6defa" c="#8f7ad0" />
        </defs>
        <Feet c="#5a4a90" />
        <Arms c="#a898d6" />
        <path d="M50 14C72 12 90 30 88 54C90 78 72 96 50 94C28 96 10 80 12 56C10 32 28 16 50 14Z" fill={`url(#${u})`} />
        <g fill="#7b5cc0" opacity=".85">
          <circle cx="33" cy="35" r="8" />
          <circle cx="50" cy="28" r="8.5" />
          <circle cx="67" cy="35" r="8" />
        </g>
        <g fill="#d9a3c9">
          {[[24, 60], [76, 62], [30, 80], [70, 82], [50, 86]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" />
          ))}
        </g>
        <g transform="translate(90 74)">
          <path d="M0-11 9-7v8c0 7-9 11-9 11s-9-4-9-11v-8z" fill="#ffd34d" stroke="#a87a00" strokeWidth="1.6" />
          <path d="m-3.5 0 2.5 3 4.5-5" stroke="#a87a00" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
        <Shine />
        <Face cx={50} cy={60} mood={mood} />
      </>
    );
  } else if (k === 3) {
    body = (
      <>
        <defs>
          <Grad id={u} a="#f6d4fc" b="#c065d8" c="#5e2275" />
        </defs>
        <Feet c="#5e2275" />
        <Arms c="#9a45b8" />
        <path d="M50 22C64 16 80 26 82 42C92 52 86 72 72 80C66 94 42 95 33 86C17 85 11 67 19 55C11 40 26 24 50 22Z" fill={`url(#${u})`} />
        <g fill="#6d2a88">
          {[[30, 50], [70, 52], [38, 84], [66, 82], [24, 66], [78, 68]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.3" />
          ))}
        </g>
        <g transform="rotate(-32 64 32)">
          <rect x="49" y="26" width="32" height="12" rx="6" fill="#f6cfa4" stroke="#d29a62" strokeWidth="1.2" />
          <rect x="59.5" y="26" width="11" height="12" fill="#e9b67f" />
        </g>
        <Shine />
        <Face cx={50} cy={60} mood={mood} />
      </>
    );
  } else if (k === 4) {
    body = (
      <>
        <defs>
          <Grad id={u} a="#d4ebff" b="#6aaee8" c="#1f5fa3" />
          <Grad id={`${u}n`} a="#a68ae6" b="#5a3aa8" c="#2e1a6e" />
        </defs>
        <Feet c="#174a80" />
        <Arms c="#3d80c6" />
        <circle cx="50" cy="56" r="40" fill={`url(#${u})`} />
        <circle cx="50" cy="58" r="31" fill={`url(#${u}n)`} />
        <path d="M94 82V66m0 0-7-10m7 10 7-10" stroke="#ffd34d" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <Shine />
        <Face cx={50} cy={56} mood={mood} />
      </>
    );
  } else if (k === 5) {
    body = (
      <>
        <defs>
          <Grad id={u} a="#a7f3d0" b="#2dd4bf" c="#0f766e" />
        </defs>
        <Feet c="#0f766e" />
        <Arms c="#14b8a6" />
        <path d="M50 15C65 10 79 20 84 32C94 38 94 56 85 66C90 80 76 95 60 92C48 99 30 94 24 82C11 76 9 56 17 44C14 28 31 18 50 15Z" fill={`url(#${u})`} />
        <ellipse cx="42" cy="34" rx="12" ry="8" fill="#0f766e" opacity=".35" transform="rotate(-18 42 34)" />
        <circle cx="72" cy="74" r="4.5" fill="#99f6e4" opacity=".6" />
        <circle cx="28" cy="72" r="3.5" fill="#99f6e4" opacity=".5" />
        <Shine />
        <Face cx={50} cy={57} mood={mood} />
      </>
    );
  } else if (k === 6) {
    body = (
      <>
        <defs>
          <Grad id={u} a="#fed7aa" b="#fb923c" c="#c2410c" />
          <Grad id={`${u}b`} a="#ffffff" b="#e2e8f0" c="#94a3b8" />
        </defs>
        <Feet c="#9a3412" />
        <Arms c="#ea580c" />
        <rect x="23" y="16" width="54" height="80" rx="27" fill={`url(#${u}b)`} />
        <path d="M23 54h54v15a27 27 0 0 1-54 0z" fill={`url(#${u})`} />
        <path d="M46 27h8v14h-8zM43 31h14v6H43z" fill="#ef4444" opacity=".85" />
        <Shine />
        <Face cx={50} cy={58} mood={mood} />
      </>
    );
  } else {
    body = (
      <>
        <defs>
          <Grad id={u} a="#fef08a" b="#facc15" c="#a16207" />
        </defs>
        <path d="M24 22q-9-9-14-3M76 22q9-9 14-3M16 80q-10 8-5 15M84 80q10 8 5 15" stroke="#ca8a04" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <Feet c="#854d0e" />
        <Arms c="#ca8a04" />
        <rect x="20" y="20" width="60" height="72" rx="30" fill={`url(#${u})`} />
        <circle cx="34" cy="34" r="4" fill="#ca8a04" opacity=".35" />
        <circle cx="68" cy="76" r="5" fill="#ca8a04" opacity=".35" />
        <Shine />
        <Face cx={50} cy={56} mood={mood} />
      </>
    );
  }
  return (
    <svg viewBox="0 0 100 110" className={`mp-char ${className}`} aria-hidden>
      {body}
    </svg>
  );
}

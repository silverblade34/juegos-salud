/** Efectos de sonido sintetizados (sin archivos, funcionan offline). */
let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem("saludplay.muted") === "1";
  } catch {
    return false;
  }
})();

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("saludplay.muted", m ? "1" : "0");
  } catch {
    /* almacenamiento no disponible */
  }
}

/** Contexto de audio compartido (null si está silenciado o no hay audio) */
export function audioContext(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(f: number, d: number, { type = "sine" as OscillatorType, v = 0.12, t = 0, to }: { type?: OscillatorType; v?: number; t?: number; to?: number } = {}) {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const s = ctx.currentTime + t;
    o.type = type;
    o.frequency.setValueAtTime(f, s);
    if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
    g.gain.setValueAtTime(v, s);
    g.gain.exponentialRampToValueAtTime(0.001, s + d);
    o.connect(g).connect(ctx.destination);
    o.start(s);
    o.stop(s + d + 0.02);
  } catch {
    /* sin audio */
  }
}

export const sfx = {
  roll() {
    let t = 0;
    for (let i = 0; i < 12; i++) {
      tone(300 + Math.random() * 500, 0.035, { type: "square", v: 0.04, t });
      t += 0.05 + i * 0.012;
    }
    tone(140, 0.12, { type: "triangle", v: 0.14, t: t + 0.05 });
  },
  hop: () => tone(520, 0.08, { type: "triangle", v: 0.07, to: 880 }),
  ok: () => [660, 880, 1320].forEach((f, i) => tone(f, 0.14, { type: "triangle", v: 0.1, t: i * 0.1 })),
  bad: () => tone(300, 0.4, { type: "sawtooth", v: 0.05, to: 90 }),
  tick: () => tone(1200, 0.02, { type: "square", v: 0.025 }),
  click: () => tone(900, 0.03, { type: "triangle", v: 0.05 }),
  focus: () => tone(240, 0.05, { type: "sine", v: 0.03 }),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: "triangle", v: 0.1, t: i * 0.13 }))
};

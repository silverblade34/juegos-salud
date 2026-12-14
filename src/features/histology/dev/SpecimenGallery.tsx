import { useEffect, useRef, useState } from "react";
import { AREAS, FIELD, SPECIMENS, renderField, type Specimen } from "@/features/histology/specimens";

/** Herramienta de desarrollo (/dev/muestras): todas las muestras a 10x, 40x y 100x para revisarlas de un vistazo. */

const VIEWS = [
  { label: "10x", w: FIELD },
  { label: "40x", w: 760 },
  { label: "100x", w: 340 }
];

function Thumb({ sp, seed }: { sp: Specimen; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const c = ref.current!;
    const t = performance.now();
    const f = renderField(sp.id, seed);
    setMs(Math.round(performance.now() - t));
    const q = f.width / FIELD;
    const S = 220;
    c.width = S * 3;
    c.height = S;
    const ctx = c.getContext("2d")!;
    VIEWS.forEach((v, i) => {
      const s = (FIELD / 2 - v.w / 2) * q;
      ctx.drawImage(f, s, s, v.w * q, v.w * q, i * S, 0, S, S);
    });
  }, [sp.id, seed]);
  return (
    <figure style={{ margin: 0, display: "grid", gap: 6 }}>
      <canvas ref={ref} style={{ width: 660, height: 220, borderRadius: 10, background: "#000" }} />
      <figcaption style={{ fontSize: 13 }}>
        <strong>{sp.name}</strong> <span className="subtle">· {sp.id} · {sp.stain} · nivel {sp.level} · {sp.minMag}x · {ms} ms</span>
      </figcaption>
    </figure>
  );
}

export default function SpecimenGallery() {
  const [seed, setSeed] = useState(1234);
  const [area, setArea] = useState(AREAS[0].id);
  const list = SPECIMENS.filter((s) => s.area === area);
  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 16 }}>
      <div className="row">
        <h2>Muestras ({SPECIMENS.length})</h2>
        {AREAS.map((a) => (
          <button key={a.id} className="btn btn--sm" aria-pressed={a.id === area} onClick={() => setArea(a.id)} data-area={a.id}>
            {a.label} {SPECIMENS.filter((s) => s.area === a.id).length}
          </button>
        ))}
        <button className="btn btn--sm" onClick={() => setSeed((s) => s + 1)}>Otra semilla</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 660px)", gap: 18 }}>
        {list.map((s) => (
          <Thumb key={s.id} sp={s} seed={seed} />
        ))}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";

const PIPS: Record<number, number[]> = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const FACE: Record<number, string> = { 1: "rotateY(0deg)", 6: "rotateY(180deg)", 2: "rotateY(90deg)", 5: "rotateY(-90deg)", 3: "rotateX(90deg)", 4: "rotateX(-90deg)" };
const SHOW: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };

/** Dado 3D en CSS. Gira cada vez que cambia `nonce`. */
export function Die({ value, nonce }: { value: number; nonce: number }) {
  const spins = useRef(0);
  const [transform, setTransform] = useState(() => {
    const [x, y] = SHOW[value];
    return `rotateX(${x}deg) rotateY(${y}deg)`;
  });
  useEffect(() => {
    if (!nonce) return;
    spins.current++;
    const [x, y] = SHOW[value];
    const s = spins.current;
    setTransform(`rotateX(${720 * s + x}deg) rotateY(${720 * s + y}deg) rotateZ(${360 * s}deg)`);
  }, [nonce, value]);
  return (
    <div className="die">
      <div className="die__cube" style={{ transform }}>
        {[1, 2, 3, 4, 5, 6].map((v) => (
          <div key={v} className="die__face" style={{ transform: `${FACE[v]} translateZ(calc(var(--die) / 2))` }}>
            {PIPS[v].map((k) => (
              <i key={k} style={{ gridRow: Math.ceil(k / 3), gridColumn: ((k - 1) % 3) + 1 }} />
            ))}
          </div>
        ))}
      </div>
      <div className="die__shadow" />
    </div>
  );
}

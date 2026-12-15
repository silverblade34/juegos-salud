import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { CameraControls, ContactShadows, Environment, Lightformer, PerformanceMonitor, Stats } from "@react-three/drei";
import * as THREE from "three";
import { ArrowLeft, Search } from "lucide-react";
import type { GuardiaCase, Region, Vitals } from "./cases";
import { REGIONS } from "./cases";
import { HOW, signsOf, type Look, type Sign, type SpotId } from "./signs";
import { HOME, REGION_BOX, spotOf, viewOf, type V3 } from "./sceneSpots";
import { Bed, Equipment, Lights, Monitor, Pulse, Room, ShadowSetter, type ScenePulse } from "./ErRoom";
import { ErPatient, SignFx } from "./ErPatient";
import { QUALITY, TIER_NAME, initialTier, showFps, type Tier } from "./quality";

export type { ScenePulse };

/**
 * Sala de emergencia en 3D (todo modelado por código, funciona sin conexión).
 * Las regiones se tocan para examinarlas; cada hallazgo queda marcado en el cuerpo
 * y al tocarlo la cámara se acerca a esa zona y muestra el signo.
 */

export interface ErSceneProps {
  c: GuardiaCase;
  stability: number;
  vitals: Vitals;
  exams: string[];
  treatments: string[];
  explored: Region[];
  pulse: ScenePulse | null;
  canExplore: boolean;
  onRegion?: (r: Region) => void;
  focus?: string | null;
  onFocus?: (id: string | null) => void;
  /** Animación de llegada de la camilla */
  arriving?: boolean;
}

const LOWER_BODY = new Set(["perineum", "knees", "legs", "knee", "urineBag"]);

/** Vista de cada región cuando se mira sin un hallazgo concreto (focus = "region:<id>") */
const REGION_VIEW: Record<Region, SpotId> = { cabeza: "face", torax: "lungs", abdomen: "abdomen", extremidades: "legs" };
type View = { id: string; spot: SpotId };

interface PinItem {
  key: string;
  pos: V3;
}

export default function ErScene(props: ErSceneProps) {
  const { c, explored, focus, onFocus, canExplore, arriving } = props;
  const [hover, setHover] = useState<string | null>(null);
  const pins = useRef<Record<string, HTMLButtonElement | null>>({});
  // escena ancha: la tarjeta del hallazgo va a la derecha; angosta: abajo
  const stage = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width / Math.max(1, e.contentRect.height) > 1.3 && e.contentRect.width > 480));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const signs = useMemo(() => signsOf(c.id), [c.id]);
  const shown = useMemo(() => signs.filter((s) => explored.includes(s.region)), [signs, explored]);
  const focusSign = shown.find((s) => s.id === focus) ?? null;
  const focusRegion = !focusSign && focus?.startsWith("region:") ? (focus.slice(7) as Region) : null;
  const view: View | null = focusSign ?? (focusRegion ? { id: focus!, spot: REGION_VIEW[focusRegion] } : null);
  const looks = useMemo(() => new Set<Look>(shown.map((s) => s.look)), [shown]);
  const uncovered = explored.includes("extremidades") || (!!view && LOWER_BODY.has(view.spot));

  const regionPins = !arriving && canExplore && !view ? REGIONS.filter((r) => !explored.includes(r.id)) : [];
  const signPins = arriving || view ? [] : shown;
  const items: PinItem[] = [
    ...regionPins.map((r) => {
      const b = REGION_BOX[r.id];
      return { key: `r:${r.id}`, pos: [b.pos[0], b.pos[1] + b.size[1] / 2 + 0.08, b.pos[2] + 0.06] as V3 };
    }),
    ...signPins.map((s) => ({ key: `s:${s.id}`, pos: spotOf(s.spot) }))
  ];

  useEffect(() => {
    document.body.style.cursor = hover ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);
  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onFocus?.(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, onFocus]);

  const critical = props.stability < 25;
  // calidad adaptable: empieza según el equipo y baja/sube con los fps reales
  const [cap] = useState(initialTier);
  const [tier, setTier] = useState<Tier>(cap);
  const q = QUALITY[tier];
  const [fps] = useState(showFps);
  return (
    <div ref={stage} className={`gd-stage ${view ? "is-focused" : ""} ${wide ? "is-wide" : ""}`} data-calidad={TIER_NAME[tier]}>
      <Canvas shadows="soft" camera={{ position: HOME.pos, fov: 38, near: 0.02, far: 40 }} dpr={q.dpr} gl={{ antialias: cap > 0, toneMappingExposure: 1.05, powerPreference: "high-performance" }}>
        <PerformanceMonitor
          flipflops={3}
          onDecline={() => setTier((t) => Math.max(0, t - 1) as Tier)}
          onIncline={() => setTier((t) => Math.min(cap, t + 1) as Tier)}
          onFallback={() => setTier(0)}
        />
        {fps && <Stats className="gd-fps" />}
        <color attach="background" args={["#0d1828"]} />
        <fog attach="fog" args={["#0d1828", 6, 12]} />
        <Lights critical={critical} shadowMap={q.shadowMap} />
        <Environment resolution={128}>
          <Lightformer intensity={2.2} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[5, 2, 1]} />
          <Lightformer intensity={0.9} position={[-3, 1.5, 2]} rotation-y={Math.PI / 3} scale={[2, 2, 1]} color="#bae6fd" />
          <Lightformer intensity={0.6} position={[3, 1.5, -2]} rotation-y={-Math.PI / 2} scale={[3, 2, 1]} color="#ccfbf1" />
        </Environment>
        <Room surgery={props.treatments.includes("cirugia")} xray={props.exams.includes("rx_torax")} />
        <Arrival arriving={!!arriving}>
          <Bed />
          <ErPatient c={c} stability={props.stability} vitals={props.vitals} looks={looks} focus={focusSign?.look ?? null} headExamined={explored.includes("cabeza")} uncovered={uncovered} />
          <SignFx looks={looks} focus={focusSign?.look ?? null} focusSpot={focusSign ? spotOf(focusSign.spot) : null} vitals={props.vitals} uncovered={uncovered} />
          {regionPins.length > 0 && <RegionZones regions={regionPins.map((r) => r.id)} hover={hover} setHover={setHover} onRegion={props.onRegion} />}
          <Equipment c={c} exams={props.exams} treatments={props.treatments} />
        </Arrival>
        <Monitor vitals={props.vitals} critical={critical} />
        <Pulse pulse={props.pulse} />
        <ContactShadows key={q.contact} position={[0, 0.002, 0]} opacity={0.55} scale={7} blur={2.6} far={2.2} resolution={q.contact} />
        <ShadowSetter />
        <CameraRig focus={view} wide={wide} />
        <PinProjector items={items} pins={pins} />
      </Canvas>

      {/* pines DOM: regiones por examinar y hallazgos encontrados */}
      <div className="gd-pins">
        {regionPins.map((r) => (
          <button
            key={r.id}
            ref={(el) => {
              pins.current[`r:${r.id}`] = el;
            }}
            className={`gd-pin ${hover === `r:${r.id}` ? "is-hover" : ""}`}
            onClick={() => props.onRegion?.(r.id)}
            onPointerEnter={() => setHover(`r:${r.id}`)}
            onPointerLeave={() => setHover((v) => (v === `r:${r.id}` ? null : v))}
            aria-label={`Examinar ${r.label}`}
          >
            + <span>{r.label}</span>
          </button>
        ))}
        {signPins.map((s) => (
          <button
            key={s.id}
            ref={(el) => {
              pins.current[`s:${s.id}`] = el;
            }}
            className={`gd-sign ${hover === `s:${s.id}` ? "is-hover" : ""}`}
            onClick={() => onFocus?.(s.id)}
            onPointerEnter={() => setHover(`s:${s.id}`)}
            onPointerLeave={() => setHover((v) => (v === `s:${s.id}` ? null : v))}
            aria-label={`Ver de cerca: ${s.label}`}
          >
            <Search size={12} strokeWidth={2.6} />
            <span>{s.label}</span>
          </button>
        ))}
      </div>

      {focusSign && <FocusCard c={c} sign={focusSign} onBack={() => onFocus?.(null)} />}
      {focusRegion && <RegionCard c={c} region={focusRegion} onBack={() => onFocus?.(null)} />}
    </div>
  );
}

function FocusCard({ c, sign, onBack }: { c: GuardiaCase; sign: Sign; onBack: () => void }) {
  const region = REGIONS.find((r) => r.id === sign.region)!;
  return (
    <div className="gd-focus" role="dialog" aria-label={sign.label}>
      <button className="gd-focus__back" onClick={onBack}>
        <ArrowLeft size={14} /> Volver a la sala
      </button>
      <span className="gd-focus__region">{region.label}</span>
      <strong className="gd-focus__title">{sign.label}</strong>
      <p className="gd-focus__finding">{c.physical[sign.region] ?? region.normal}</p>
      <p className="gd-focus__how">
        <b>Cómo se explora:</b> {HOW[sign.look]}
      </p>
    </div>
  );
}

function RegionCard({ c, region, onBack }: { c: GuardiaCase; region: Region; onBack: () => void }) {
  const r = REGIONS.find((x) => x.id === region)!;
  return (
    <div className="gd-focus" role="dialog" aria-label={r.label}>
      <button className="gd-focus__back" onClick={onBack}>
        <ArrowLeft size={14} /> Volver a la sala
      </button>
      <span className="gd-focus__region">Examen físico</span>
      <strong className="gd-focus__title">{r.label}</strong>
      <p className="gd-focus__finding">{c.physical[region] ?? r.normal}</p>
      <p className="gd-focus__how">
        <b>Se exploró:</b> {r.what}
      </p>
    </div>
  );
}

/* --------------------------------------------------------------- cámara */

function CameraRig({ focus, wide }: { focus: View | null; wide: boolean }) {
  const ref = useRef<CameraControls>(null);
  const first = useRef(true);
  useEffect(() => {
    const cc = ref.current;
    if (!cc) return;
    const v = focus ? viewOf(focus.spot) : HOME;
    const animate = !first.current;
    void cc.setLookAt(...v.pos, ...v.target, animate);
    // con un hallazgo enfocado, el sujeto sube para que la tarjeta no lo tape
    const dist = Math.hypot(v.pos[0] - v.target[0], v.pos[1] - v.target[1], v.pos[2] - v.target[2]);
    if (!focus) void cc.setFocalOffset(0, 0, 0, animate);
    else if (wide) void cc.setFocalOffset(dist * 0.26, 0, 0, animate);
    else void cc.setFocalOffset(0, dist * 0.2, 0, animate);
    first.current = false;
  }, [focus?.id, wide]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={0.14}
      maxDistance={4.6}
      minPolarAngle={0.1}
      maxPolarAngle={1.42}
      minAzimuthAngle={-0.7}
      maxAzimuthAngle={1.7}
      truckSpeed={0}
      smoothTime={0.5}
      dollySpeed={0.6}
    />
  );
}

/** Proyecta cada punto 3D a la pantalla y mueve su pin DOM (sin re-render de React) */
function PinProjector({ items, pins }: { items: PinItem[]; pins: React.RefObject<Record<string, HTMLButtonElement | null>> }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const it of items) {
      const el = pins.current?.[it.key];
      if (!el) continue;
      v.set(...it.pos).project(camera);
      el.style.opacity = v.z < 1 ? "" : "0";
      el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
    }
  });
  return null;
}

/* ------------------------------------------------- zonas tocables */

function RegionZones({ regions, hover, setHover, onRegion }: { regions: Region[]; hover: string | null; setHover: React.Dispatch<React.SetStateAction<string | null>>; onRegion?: (r: Region) => void }) {
  return (
    <group>
      {regions.map((id) => {
        const b = REGION_BOX[id];
        const key = `r:${id}`;
        return (
          <mesh
            key={id}
            position={b.pos}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(key);
            }}
            onPointerOut={() => setHover((v) => (v === key ? null : v))}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              onRegion?.(id);
            }}
          >
            <boxGeometry args={b.size} />
            <meshBasicMaterial color="#2dd4bf" transparent opacity={hover === key ? 0.14 : 0} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------ llegada de la camilla */

function Arrival({ arriving, children }: { arriving: boolean; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const started = useRef(false);
  useEffect(() => {
    if (g.current && arriving && !started.current) {
      g.current.position.x = 3.4;
      started.current = true;
    }
  }, [arriving]);
  useFrame((_, dt) => {
    if (g.current) g.current.position.x = THREE.MathUtils.damp(g.current.position.x, 0, 2.2, dt);
  });
  return <group ref={g}>{children}</group>;
}

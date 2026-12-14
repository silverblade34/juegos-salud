import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { Magnification } from "@/features/histology/OcularView";

/**
 * Microscopio óptico binocular modelado por código (sin archivos externos,
 * funciona offline). Cada pieza que se gradúa en la vida real es interactiva:
 * revólver, tornillo macrométrico, micrométrico, regulador de luz y oculares.
 * Al tocar una pieza la cámara se acerca y se puede girar arrastrando.
 */

import { OBJECTIVES, PARTS, type PartId } from "./parts";

export { OBJECTIVES, PARTS, type PartId };

type V3 = [number, number, number];
const Y_OFFSET = -0.95;
/** Distancia del eje del revólver al eje óptico */
const TURRET_R = 0.13;
type OrbitControlsImpl = { enabled: boolean; target: THREE.Vector3; update: () => void };
const PRESETS: Record<PartId | "overview" | "cover", { pos: V3; target: V3 }> = {
  overview: { pos: [2.6, 1.05, 6.1], target: [0.12, -0.12, 0] },
  cover: { pos: [2.3, 0.75, 3.6], target: [0.1, 0.12, 0] },
  ocular: { pos: [1.9, 1.5, 2.0], target: [0.36, 0.7, 0.02] },
  revolver: { pos: [-0.75, 0.65, 2.1], target: [-0.06, 0.2, 0] },
  macro: { pos: [1.35, 0.0, 1.9], target: [0.58, -0.48, 0.28] },
  micro: { pos: [1.2, -0.1, 1.65], target: [0.58, -0.46, 0.36] },
  luz: { pos: [1.45, -0.45, 2.1], target: [0.45, -1.0, 0.5] }
};

const PIN_POS: Record<PartId, V3> = {
  ocular: [0.48, 2.0, 0.14],
  revolver: [-0.12, 1.32, 0.24],
  macro: [0.6, 0.84, 0.3],
  micro: [0.6, 0.42, 0.4],
  luz: [0.45, 0.2, 0.62]
};

export interface MicroscopeProps {
  mag: Magnification;
  /** Altura de la platina 0..1 (lo que se ajusta con macro/micro) */
  stage: number;
  light: number;
  slideTint: string | null;
  slideKey: string | number;
  activePart?: PartId | null;
  showHotspots?: boolean;
  onPart?: (p: PartId | null) => void;
  /** Giro de una pieza en vueltas (+ = subir / aumentar) */
  onTurn?: (p: PartId, turns: number) => void;
}

/* ------------------------------------------------------------- materiales */

const body = new THREE.MeshPhysicalMaterial({ color: "#dfe3e8", roughness: 0.42, metalness: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.35 });
const dark = new THREE.MeshStandardMaterial({ color: "#3a434f", roughness: 0.36, metalness: 0.45 });
const satin = new THREE.MeshStandardMaterial({ color: "#5d6875", roughness: 0.4, metalness: 0.6 });
const chrome = new THREE.MeshStandardMaterial({ color: "#d4dae0", roughness: 0.16, metalness: 0.95 });
const rubber = new THREE.MeshStandardMaterial({ color: "#2a3038", roughness: 0.7, metalness: 0.05 });
const glass = new THREE.MeshPhysicalMaterial({ color: "#7cc4ff", roughness: 0.02, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 });
const ACCENT = "#2dd4bf";

/* -------------------------------------------------------------- utilidades */

function armGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.05, 0);
  s.lineTo(0.42, 0);
  s.bezierCurveTo(0.5, 0.55, 0.5, 1.25, 0.34, 1.72);
  s.lineTo(0.1, 1.86);
  s.lineTo(-0.02, 1.68);
  s.lineTo(0.14, 1.56);
  s.bezierCurveTo(0.26, 1.15, 0.24, 0.55, 0.05, 0.12);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 8, curveSegments: 40 });
  g.translate(0, 0, -0.18);
  return g;
}

/** Anillo luminoso pulsante que marca la pieza seleccionada */
function GlowRing({ radius, y = 0, tube = 0.0035 }: { radius: number; y?: number; tube?: number }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = 0.32 + Math.sin(clock.elapsedTime * 3) * 0.18;
  });
  return (
    <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[radius, tube, 12, 64]} />
      <meshBasicMaterial ref={mat} color={ACCENT} transparent toneMapped={false} />
    </mesh>
  );
}

/** Perilla moleteada (estrías alrededor) — eje Y local */
function Knurled({ radius, width, ridges = 28, mat = dark, ridgeMat = rubber, highlight }: { radius: number; width: number; ridges?: number; mat?: THREE.Material; ridgeMat?: THREE.Material; highlight?: boolean }) {
  return (
    <group>
      <mesh material={mat} castShadow>
        <cylinderGeometry args={[radius, radius, width, 48]} />
      </mesh>
      {highlight && (
        <>
          <GlowRing radius={radius + 0.012} y={width / 2 + 0.002} />
        </>
      )}
      {Array.from({ length: ridges }, (_, i) => {
        const a = (i / ridges) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * radius, 0, Math.sin(a) * radius]} rotation={[0, -a, 0]} material={ridgeMat}>
            <boxGeometry args={[0.012, width * 1.02, 0.014]} />
          </mesh>
        );
      })}
      <mesh position={[0, width / 2 + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} material={chrome}>
        <ringGeometry args={[radius * 0.55, radius * 0.62, 40]} />
      </mesh>
    </group>
  );
}

/** Hace que una pieza se pueda tocar y girar arrastrando (arriba = +) */
function useTurnable(part: PartId, p: MicroscopeProps, sensitivity: number) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  return {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (!p.onPart) return;
      e.stopPropagation();
      p.onPart(part);
      let lastY = e.nativeEvent.clientY;
      let lastX = e.nativeEvent.clientX;
      if (controls) controls.enabled = false;
      const move = (ev: PointerEvent) => {
        const d = lastY - ev.clientY + (ev.clientX - lastX) * 0.5;
        lastY = ev.clientY;
        lastX = ev.clientX;
        if (d) p.onTurn?.(part, d / sensitivity);
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        if (controls) controls.enabled = true;
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    onPointerOver: () => p.onPart && (document.body.style.cursor = "grab"),
    onPointerOut: () => (document.body.style.cursor = "")
  };
}

/* ----------------------------------------------------------------- piezas */

function Turret(p: MicroscopeProps) {
  const ref = useRef<THREE.Group>(null);
  const idx = OBJECTIVES.findIndex((o) => o.mag === p.mag);
  const target = -idx * ((Math.PI * 2) / OBJECTIVES.length);
  const active = p.activePart === "revolver";
  const handlers = useTurnable("revolver", p, 120);
  useFrame((_, dt) => {
    if (!ref.current) return;
    let d = target - ref.current.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    ref.current.rotation.y += d * Math.min(1, dt * 7);
  });
  return (
    <group position={[-0.15 + TURRET_R, 1.42, 0]} {...handlers}>
      <group ref={ref}>
        <mesh material={chrome} castShadow>
          <cylinderGeometry args={[0.2, 0.25, 0.09, 64]} />
        </mesh>
        {active && <GlowRing radius={0.275} y={0.03} />}
        <group position={[0, 0.03, 0]}>
          <Knurled radius={0.255} width={0.03} ridges={40} mat={satin} ridgeMat={dark} />
        </group>
        {OBJECTIVES.map((o, i) => {
          const a = (i / OBJECTIVES.length) * Math.PI * 2;
          const on = o.mag === p.mag;
          return (
            <group key={o.mag} position={[-Math.cos(a) * TURRET_R, -0.045, Math.sin(a) * TURRET_R]}>
              <mesh position={[0, -0.05, 0]} material={chrome}>
                <cylinderGeometry args={[0.058, 0.058, 0.1, 40]} />
              </mesh>
              <mesh position={[0, -0.105, 0]}>
                <cylinderGeometry args={[0.06, 0.06, 0.03, 40]} />
                <meshStandardMaterial color={o.band} roughness={0.35} emissive={on ? o.band : "#000"} emissiveIntensity={on ? 0.45 : 0} />
              </mesh>
              <mesh position={[0, -0.12 - o.len / 2 + 0.06, 0]} material={chrome}>
                <cylinderGeometry args={[0.047, 0.04, o.len - 0.06, 40]} />
              </mesh>
              <mesh position={[0, -0.12 - o.len + 0.05, 0]} material={dark}>
                <cylinderGeometry args={[0.03, 0.036, 0.04, 32]} />
              </mesh>
              <mesh position={[0, -0.12 - o.len + 0.029, 0]} rotation={[Math.PI / 2, 0, 0]} material={glass}>
                <circleGeometry args={[0.016, 24]} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

function FocusKnobs(p: MicroscopeProps) {
  const coarse = useRef<THREE.Group>(null);
  const fine = useRef<THREE.Group>(null);
  const macroH = useTurnable("macro", p, 160);
  const microH = useTurnable("micro", p, 160);
  useFrame(() => {
    if (coarse.current) coarse.current.rotation.y = p.stage * Math.PI * 4;
    if (fine.current) fine.current.rotation.y = p.stage * Math.PI * 40;
  });
  const side = (s: 1 | -1, interactive: boolean) => (
    <group position={[0.6, 0.62, s * 0.235]} rotation={[(s * Math.PI) / 2, 0, 0]}>
      {/* el eje Y local apunta hacia afuera */}
      <group position={[0, 0.03, 0]} ref={s === 1 ? coarse : undefined} {...(interactive ? macroH : {})}>
        <Knurled radius={0.165} width={0.06} ridges={32} highlight={interactive && p.activePart === "macro"} />
      </group>
      <mesh position={[0, 0.072, 0]} material={chrome}>
        <cylinderGeometry args={[0.07, 0.07, 0.025, 40]} />
      </mesh>
      <group position={[0, 0.1, 0]} ref={s === 1 ? fine : undefined} {...(interactive ? microH : {})}>
        <Knurled radius={0.085} width={0.05} ridges={22} mat={satin} highlight={interactive && p.activePart === "micro"} />
      </group>
    </group>
  );
  return (
    <>
      {side(1, true)}
      {side(-1, false)}
    </>
  );
}

function LightDial(p: MicroscopeProps) {
  const ref = useRef<THREE.Group>(null);
  const h = useTurnable("luz", p, 220);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = p.light * Math.PI * 1.6;
  });
  return (
    <group position={[0.45, 0.085, 0.5]} rotation={[0, 0, Math.PI / 2]} {...h}>
      <group ref={ref}>
        <Knurled radius={0.07} width={0.05} ridges={26} mat={satin} highlight={p.activePart === "luz"} />
      </group>
    </group>
  );
}

function Eyepieces(p: MicroscopeProps) {
  const active = p.activePart === "ocular";
  const handlers = {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (!p.onPart) return;
      e.stopPropagation();
      p.onPart("ocular");
    },
    onPointerOver: () => p.onPart && (document.body.style.cursor = "pointer"),
    onPointerOut: () => (document.body.style.cursor = "")
  };
  return (
    <group {...handlers}>
      {/* carcasa del prisma binocular */}
      <RoundedBox args={[0.3, 0.16, 0.36]} radius={0.05} smoothness={6} position={[0.24, 1.7, 0]} rotation={[0, 0, -0.45]} material={body} />
      {[-0.095, 0.095].map((z) => (
        <group key={z} position={[0.3, 1.77, z]} rotation={[0, 0, -0.75]}>
          <mesh material={dark} castShadow>
            <cylinderGeometry args={[0.045, 0.05, 0.36, 40]} />
          </mesh>
          {active && <GlowRing radius={0.075} y={0.2} />}
          <group position={[0, 0.1, 0]}>
            <Knurled radius={0.054} width={0.035} ridges={20} mat={satin} />
          </group>
          <mesh position={[0, 0.2, 0]} material={rubber}>
            <cylinderGeometry args={[0.06, 0.054, 0.06, 40]} />
          </mesh>
          <mesh position={[0, 0.231, 0]} rotation={[-Math.PI / 2, 0, 0]} material={glass}>
            <circleGeometry args={[0.04, 32]} />
          </mesh>
        </group>
      ))}
      {/* barra interpupilar */}
      <mesh position={[0.34, 1.79, 0]} rotation={[Math.PI / 2, 0, 0]} material={chrome}>
        <cylinderGeometry args={[0.012, 0.012, 0.19, 16]} />
      </mesh>
    </group>
  );
}

function Stage({ stage, tint, slideKey }: { stage: number; tint: string | null; slideKey: string | number }) {
  const group = useRef<THREE.Group>(null);
  const slide = useRef<THREE.Group>(null);
  const anim = useRef({ key: slideKey, t: 0 });
  if (anim.current.key !== slideKey) anim.current = { key: slideKey, t: 0 };
  useFrame((_, dt) => {
    if (group.current) group.current.position.y = THREE.MathUtils.lerp(group.current.position.y, (stage - 0.5) * 0.14, Math.min(1, dt * 14));
    if (!slide.current) return;
    anim.current.t = Math.min(1, anim.current.t + dt * 1.4);
    const e = 1 - Math.pow(1 - anim.current.t, 3);
    slide.current.position.z = THREE.MathUtils.lerp(-1.3, 0, e);
    slide.current.visible = tint !== null;
  });
  return (
    <group ref={group}>
      {/* soporte de la platina al brazo */}
      <RoundedBox args={[0.24, 0.12, 0.3]} radius={0.03} smoothness={4} position={[0.38, 0.83, 0]} material={satin} />
      <RoundedBox args={[0.95, 0.05, 0.85]} radius={0.02} smoothness={4} position={[-0.1, 0.875, 0]} material={dark} castShadow />
      <mesh position={[-0.15, 0.902, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.05, 0.075, 40]} />
        <meshBasicMaterial color="#07090b" />
      </mesh>
      {/* pinzas */}
      {[-0.17, 0.17].map((z) => (
        <group key={z} position={[0.05, 0.912, z]}>
          <mesh material={chrome}>
            <boxGeometry args={[0.26, 0.008, 0.03]} />
          </mesh>
          <mesh position={[0.13, 0.008, 0]} material={chrome}>
            <cylinderGeometry args={[0.018, 0.018, 0.025, 20]} />
          </mesh>
        </group>
      ))}
      {/* carro: mandos X/Y coaxiales bajo la platina */}
      <group position={[0.24, 0.78, 0.36]}>
        <mesh material={chrome}>
          <cylinderGeometry args={[0.01, 0.01, 0.12, 12]} />
        </mesh>
        <group position={[0, -0.04, 0]}>
          <Knurled radius={0.035} width={0.035} ridges={16} />
        </group>
        <group position={[0, -0.085, 0]}>
          <Knurled radius={0.028} width={0.035} ridges={14} mat={satin} />
        </group>
      </group>
      {/* condensador con diafragma iris */}
      <mesh position={[-0.15, 0.76, 0]} material={dark}>
        <cylinderGeometry args={[0.1, 0.085, 0.13, 40]} />
      </mesh>
      <mesh position={[-0.15, 0.71, 0]} material={chrome}>
        <torusGeometry args={[0.092, 0.008, 12, 40]} />
      </mesh>
      <mesh position={[-0.05, 0.71, 0.08]} rotation={[0, -0.7, Math.PI / 2]} material={chrome}>
        <cylinderGeometry args={[0.006, 0.006, 0.09, 8]} />
      </mesh>
      {/* portaobjetos */}
      <group ref={slide} position={[-0.15, 0.905, 0]}>
        <mesh>
          <boxGeometry args={[0.32, 0.012, 0.9]} />
          <meshPhysicalMaterial color="#e8f4ff" roughness={0.05} transparent opacity={0.45} clearcoat={1} />
        </mesh>
        <mesh position={[0, 0.0075, -0.32]}>
          <boxGeometry args={[0.3, 0.002, 0.2]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.9} />
        </mesh>
        {tint && (
          <mesh position={[0, 0.0075, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.11, 48]} />
            <meshStandardMaterial color={tint} transparent opacity={0.8} roughness={0.6} />
          </mesh>
        )}
        {tint && (
          <mesh position={[0, 0.012, 0.02]}>
            <boxGeometry args={[0.2, 0.002, 0.2]} />
            <meshPhysicalMaterial color="#ffffff" transparent opacity={0.18} roughness={0} />
          </mesh>
        )}
      </group>
    </group>
  );
}

export function MicroscopeModel(p: MicroscopeProps) {
  const arm = useMemo(armGeometry, []);
  const lampMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#fff7e0", emissive: "#ffe8b0", emissiveIntensity: 1 }), []);
  useFrame(() => {
    lampMat.emissiveIntensity = 0.3 + p.light * 3;
  });
  return (
    <group position={[0, Y_OFFSET, 0]}>
      {/* base */}
      <RoundedBox args={[1.35, 0.16, 1.05]} radius={0.07} smoothness={8} position={[0.12, 0.08, 0]} material={body} castShadow receiveShadow />
      <RoundedBox args={[1.18, 0.025, 0.88]} radius={0.012} smoothness={4} position={[0.1, 0.17, 0]} material={dark} />
      <mesh position={[0.66, 0.08, 0.528]} material={dark}>
        <boxGeometry args={[0.08, 0.04, 0.008]} />
      </mesh>
      {/* iluminador */}
      <mesh position={[-0.15, 0.215, 0]} material={chrome}>
        <cylinderGeometry args={[0.12, 0.14, 0.07, 48]} />
      </mesh>
      <mesh position={[-0.15, 0.252, 0]} material={lampMat}>
        <cylinderGeometry args={[0.085, 0.085, 0.01, 48]} />
      </mesh>
      <pointLight position={[-0.15, 0.4, 0]} intensity={p.light * 1.4} color="#ffe9c2" distance={1.3} />
      <LightDial {...p} />
      {/* brazo */}
      <mesh geometry={arm} material={body} position={[0.35, 0.16, 0]} scale={[1, 0.8, 1]} castShadow />
      <Stage stage={p.stage} tint={p.slideTint} slideKey={p.slideKey} />
      <FocusKnobs {...p} />
      {/* cabezal */}
      <RoundedBox args={[0.74, 0.2, 0.42]} radius={0.07} smoothness={8} position={[0.08, 1.55, 0]} material={body} castShadow />
      <mesh position={[-0.15 + TURRET_R, 1.445, 0]} material={satin}>
        <cylinderGeometry args={[0.16, 0.16, 0.02, 48]} />
      </mesh>
      <Turret {...p} />
      <Eyepieces {...p} />
      {p.showHotspots &&
        PARTS.map((part) => (
          <Html key={part.id} position={PIN_POS[part.id]} center zIndexRange={[4, 0]}>
            <button type="button" className={`hotspot ${p.activePart === part.id ? "is-active" : ""}`} onClick={() => p.onPart?.(part.id)} aria-label={part.label}>
              <span className="hotspot__dot" />
              <span className="hotspot__label">{part.short}</span>
            </button>
          </Html>
        ))}
    </group>
  );
}

/** Mueve la cámara suavemente hacia la pieza activa */
function CameraRig({ view }: { view: keyof typeof PRESETS }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const aspect = useThree((s) => s.size.width / s.size.height);
  const goal = useRef({ pos: new THREE.Vector3(), target: new THREE.Vector3(), animating: true });
  useEffect(() => {
    if (!controls) return;
    const stop = () => (goal.current.animating = false);
    const c = controls as unknown as THREE.EventDispatcher<{ start: object }>;
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  }, [controls]);
  useEffect(() => {
    const p = PRESETS[view];
    // en pantallas verticales (celular) alejamos la cámara para que entre todo el equipo
    const whole = view === "overview" || view === "cover";
    const k = (aspect < 0.8 ? (whole ? 1.75 : 1.3) : aspect < 1.3 ? 1.18 : 1) * (whole ? 1 : 1.3);
    goal.current.target.set(...p.target);
    goal.current.pos.set(...p.pos).sub(goal.current.target).multiplyScalar(k).add(goal.current.target);
    goal.current.animating = true;
  }, [view, aspect]);
  useFrame((_, dt) => {
    const g = goal.current;
    if (!g.animating) return;
    const k = 1 - Math.pow(0.002, dt);
    camera.position.lerp(g.pos, k);
    if (controls) {
      controls.target.lerp(g.target, k);
      controls.update();
    } else camera.lookAt(g.target);
    if (camera.position.distanceTo(g.pos) < 0.01) g.animating = false;
  });
  return null;
}

function Studio({ children }: { children?: ReactNode }) {
  return (
    <>
      <hemisphereLight args={["#e6f0ff", "#1c2638", 0.5]} />
      <ambientLight intensity={0.18} />
      <directionalLight position={[-3, 5, 3]} intensity={1.25} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <directionalLight position={[3.5, 2.5, 3]} intensity={0.35} color="#fff4e6" />
      <directionalLight position={[2, 3, -4]} intensity={0.8} color="#a8dcff" />
      <directionalLight position={[-4, 1, -3]} intensity={0.6} color="#c7d2fe" />
      {children}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.6} position={[0, 4, 2]} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={0.7} position={[0, 1, 5]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#ffffff" position={[3, 1, -4]} scale={[4, 4, 1]} rotation-y={Math.PI} />
        <Lightformer form="rect" intensity={1.4} color="#9ad8ff" position={[-4, 1, -2]} scale={[2, 4, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="ring" intensity={2} color="#ffe6c4" position={[4, 2, 3]} scale={2} />
      </Environment>
    </>
  );
}

export function Microscope3D(props: MicroscopeProps & { cover?: boolean }) {
  const view = props.cover ? "cover" : (props.activePart ?? "overview");
  const start = PRESETS[props.cover ? "cover" : "overview"].pos;
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: start, fov: 32 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95, preserveDrawingBuffer: !!props.cover }}
      onPointerMissed={() => props.onPart?.(null)}
      style={{ touchAction: "none" }}
    >
      <Studio>
        <MicroscopeModel {...props} />
        <ContactShadows position={[0, Y_OFFSET, 0]} opacity={0.55} scale={5} blur={2.6} far={2} />
      </Studio>
      {!props.cover && <OrbitControls makeDefault enablePan={false} enableDamping dampingFactor={0.08} rotateSpeed={0.9} minDistance={0.8} maxDistance={14} minPolarAngle={0.12} maxPolarAngle={1.68} />}
      <CameraRig view={view} />
    </Canvas>
  );
}

export { Studio, Y_OFFSET };

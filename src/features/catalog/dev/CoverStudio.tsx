import { Suspense, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Center, ContactShadows, Line, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { MicroscopeModel, Studio } from "@/games/microscope/Microscope3D";
import { BoneModel } from "@/games/osteo/BoneViewer";
/** Tipos de casilla del tablero de la portada (decorativo) */
const TILES = "SPIPDIPIRPIDPIRPIDPIPDIPRIPF".split("");
import { Button } from "@/ui/Button";

/**
 * Herramienta de desarrollo (/dev/portadas): renderiza las portadas 3D del catálogo
 * con los mismos modelos de los juegos y las guarda como WebP en public/covers.
 * Así el home carga imágenes livianas en vez de abrir varios contextos WebGL.
 */

const TILE_COLOR: Record<string, string> = { S: "#10b981", P: "#3b82f6", I: "#8b5cf6", D: "#f59e0b", R: "#64748b", F: "#f43f5e" };

function heartShape(s = 1) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.9 * s);
  h.bezierCurveTo(-0.2 * s, -0.6 * s, -1 * s, -0.25 * s, -1 * s, 0.25 * s);
  h.bezierCurveTo(-1 * s, 0.75 * s, -0.45 * s, 0.95 * s, 0, 0.5 * s);
  h.bezierCurveTo(0.45 * s, 0.95 * s, 1 * s, 0.75 * s, 1 * s, 0.25 * s);
  h.bezierCurveTo(1 * s, -0.25 * s, 0.2 * s, -0.6 * s, 0, -0.9 * s);
  return h;
}

function Erythrocyte({ position, rotation }: { position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow>
        <torusGeometry args={[0.17, 0.095, 32, 64]} />
        <meshPhysicalMaterial color="#e11d48" roughness={0.25} clearcoat={0.8} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.17, 0.17, 0.08, 48]} />
        <meshPhysicalMaterial color="#be123c" roughness={0.35} />
      </mesh>
    </group>
  );
}

function Neutrophil({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[0.26, 48, 48]} />
        <meshPhysicalMaterial color="#ede9fe" roughness={0.35} transmission={0.2} thickness={0.3} clearcoat={0.6} />
      </mesh>
      {[[-0.1, 0.12, 0.17], [0.06, 0.17, 0.15], [0.16, 0.05, 0.16], [0.02, -0.02, 0.22]].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]}>
          <sphereGeometry args={[0.09, 24, 24]} />
          <meshStandardMaterial color="#6d28d9" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function Lymphocyte({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[0.22, 48, 48]} />
        <meshPhysicalMaterial color="#93c5fd" roughness={0.3} clearcoat={0.6} />
      </mesh>
      <mesh position={[0.02, 0.03, 0.06]}>
        <sphereGeometry args={[0.18, 40, 40]} />
        <meshStandardMaterial color="#4c1d95" roughness={0.45} />
      </mesh>
    </group>
  );
}

function Die({ position }: { position: [number, number, number] }) {
  const pip = (p: [number, number, number]) => (
    <mesh position={p}>
      <sphereGeometry args={[0.03, 16, 16]} />
      <meshStandardMaterial color="#be123c" />
    </mesh>
  );
  const s = 0.161;
  return (
    <group position={position} rotation={[0.35, 0.6, 0.15]}>
      <RoundedBox args={[0.32, 0.32, 0.32]} radius={0.06} smoothness={6} castShadow>
        <meshPhysicalMaterial color="#f8fafc" roughness={0.25} clearcoat={1} />
      </RoundedBox>
      {pip([0, s, 0])}
      {[[-0.08, -0.08], [0.08, 0.08], [0, 0], [-0.08, 0.08], [0.08, -0.08]].map(([a, b], i) => <group key={`z${i}`}>{pip([a, b, s])}</group>)}
      {[[-0.08, -0.08], [0.08, 0.08]].map(([a, b], i) => <group key={`x${i}`}>{pip([s, a, b])}</group>)}
    </group>
  );
}

function BoardScene() {
  const heart = useMemo(() => new THREE.ExtrudeGeometry(heartShape(0.55), { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 8, curveSegments: 40 }), []);
  const cells = useMemo(() => {
    const path: [number, number][] = [];
    for (let r = 7; r >= 0; r--) path.push([r, 0]);
    for (let c = 1; c <= 7; c++) path.push([0, c]);
    for (let r = 1; r <= 7; r++) path.push([r, 7]);
    for (let c = 6; c >= 1; c--) path.push([7, c]);
    return path;
  }, []);
  const cell = 0.5;
  const pos = (r: number, c: number): [number, number, number] => [(c - 3.5) * cell, 0.2, (r - 3.5) * cell];
  return (
    <group rotation={[0, -0.5, 0]} position={[0, -0.4, 0]}>
      <RoundedBox args={[4.3, 0.26, 4.3]} radius={0.12} smoothness={6} receiveShadow castShadow>
        <meshPhysicalMaterial color="#16213a" roughness={0.4} clearcoat={0.5} />
      </RoundedBox>
      <RoundedBox args={[2.9, 0.04, 2.9]} radius={0.08} smoothness={4} position={[0, 0.14, 0]}>
        <meshStandardMaterial color="#0e1729" roughness={0.6} />
      </RoundedBox>
      {cells.map(([r, c], i) => (
        <RoundedBox key={i} args={[0.44, 0.09, 0.44]} radius={0.05} smoothness={4} position={pos(r, c)} castShadow>
          <meshPhysicalMaterial color={TILE_COLOR[TILES[i]]} roughness={0.3} clearcoat={0.7} />
        </RoundedBox>
      ))}
      <mesh geometry={heart} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, -0.05]} castShadow>
        <meshPhysicalMaterial color="#f43f5e" roughness={0.2} clearcoat={1} emissive="#9f1239" emissiveIntensity={0.25} />
      </mesh>
      <Erythrocyte position={[pos(5, 0)[0], 0.47, pos(5, 0)[2]]} rotation={[0.3, 0.4, 0.2]} />
      <Neutrophil position={[pos(0, 2)[0], 0.5, pos(0, 2)[2]]} />
      <Lymphocyte position={[pos(3, 7)[0], 0.46, pos(3, 7)[2]]} />
      <Die position={[0.75, 0.42, 0.85]} />
    </group>
  );
}

function BoneScene() {
  // modelos reales (BodyParts3D): cráneo con un hueso resaltado y un fémur detrás
  return (
    <group>
      <group position={[-0.45, 0, 0.3]} rotation={[0.05, 0.7, 0]}>
        <BoneModel file="craneo" view="ant" highlight={["temporal-r", "zygomatic-r"]} />
      </group>
      <group position={[1.15, 0.05, -0.5]} rotation={[0, -0.4, 0.5]} scale={0.95}>
        <BoneModel file="femur" view="ant" />
      </group>
    </group>
  );
}

function QuizScene() {
  const colors = ["#3b82f6", "#f43f5e", "#f59e0b", "#10b981"];
  return (
    <group position={[0, -0.1, 0]}>
      {colors.map((c, i) => (
        <RoundedBox key={c} args={[1.1, 0.5, 0.16]} radius={0.08} smoothness={6} position={[(i % 2) * 1.25 - 0.95, Math.floor(i / 2) * -0.62 + 0.55, i * 0.05]} rotation={[0.1, 0.25, 0]} castShadow>
          <meshPhysicalMaterial color={c} roughness={0.25} clearcoat={1} />
        </RoundedBox>
      ))}
      <group position={[1.55, -0.1, 0.5]} rotation={[0.1, -0.45, 0.08]}>
        <RoundedBox args={[0.72, 1.4, 0.08]} radius={0.1} smoothness={6} castShadow>
          <meshPhysicalMaterial color="#0f172a" roughness={0.3} clearcoat={1} />
        </RoundedBox>
        {colors.map((c, i) => (
          <RoundedBox key={c} args={[0.26, 0.26, 0.02]} radius={0.04} position={[(i % 2) * 0.3 - 0.15, Math.floor(i / 2) * -0.32 - 0.05, 0.05]}>
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.4} />
          </RoundedBox>
        ))}
      </group>
    </group>
  );
}

function MonitorScene() {
  const ecg = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 120; i++) {
      const x = -1.05 + (i / 120) * 2.1;
      const ph = (i % 40) / 40;
      const y = ph > 0.42 && ph < 0.46 ? 0.42 : ph >= 0.46 && ph < 0.5 ? -0.28 : ph > 0.3 && ph < 0.36 ? 0.06 : ph > 0.62 && ph < 0.72 ? 0.1 : 0;
      pts.push([x, y, 0.07]);
    }
    return pts;
  }, []);
  return (
    <group rotation={[0.05, -0.35, 0]}>
      <RoundedBox args={[2.6, 1.7, 0.35]} radius={0.12} smoothness={6} castShadow>
        <meshPhysicalMaterial color="#cbd5e1" roughness={0.35} clearcoat={0.6} />
      </RoundedBox>
      <RoundedBox args={[2.3, 1.35, 0.05]} radius={0.05} position={[0, 0.05, 0.16]}>
        <meshStandardMaterial color="#020617" roughness={0.2} />
      </RoundedBox>
      <group position={[0, 0.15, 0.13]}>
        <Line points={ecg} color="#2dd4bf" lineWidth={3} />
      </group>
      {[0.55, 0.75, 0.95].map((x, i) => (
        <mesh key={x} position={[x - 0.2, -0.45, 0.2]}>
          <boxGeometry args={[0.16, 0.06, 0.01]} />
          <meshBasicMaterial color={["#2dd4bf", "#fbbf24", "#38bdf8"][i]} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Encuadra la cámara proyectando los vértices reales: el modelo queda centrado y ocupa 1/margin del lienzo. */
function Fit({ children, margin }: { children: ReactNode; margin: number }) {
  const ref = useRef<THREE.Group>(null);
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (frames.current++ < 2 || done.current || !ref.current) return;
    ref.current.updateWorldMatrix(true, true);
    const pts: THREE.Vector3[] = [];
    ref.current.traverse((o) => {
      const m = o as THREE.Mesh;
      const pos = m.isMesh ? (m.geometry?.attributes.position as THREE.BufferAttribute | undefined) : undefined;
      if (!pos) return;
      const step = Math.max(1, Math.floor(pos.count / 400));
      for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    if (!pts.length) return;
    done.current = true;
    const box = new THREE.Box3().setFromPoints(pts);
    const target = box.getCenter(new THREE.Vector3());
    const dir = camera.position.clone().sub(target).normalize();
    const extent = (d: number) => {
      camera.position.copy(target).addScaledVector(dir, d);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        const v = p.clone().project(camera);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      return { minX, maxX, minY, maxY };
    };
    for (let round = 0; round < 3; round++) {
      let lo = 0.2, hi = 40;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        const e = extent(mid);
        const span = Math.max(e.maxX - e.minX, e.maxY - e.minY) / 2;
        if (span > 1 / margin) lo = mid; else hi = mid;
      }
      const e = extent(hi);
      const d = hi;
      const halfH = d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, ((e.minX + e.maxX) / 2) * halfH * camera.aspect).addScaledVector(up, ((e.minY + e.maxY) / 2) * halfH);
      extent(d);
    }
  });
  return <group ref={ref}>{children}</group>;
}

const SCENES: { id: string; camera: [number, number, number]; fov?: number; margin?: number; node: ReactNode }[] = [
  { id: "microscopio", camera: [2.6, 1.0, 4.2], fov: 30, margin: 1.12, node: <MicroscopeModel mag={40} stage={0.5} light={0.9} slideTint="#c97b92" slideKey="cover" /> },
  { id: "hemaplay", camera: [0, 3.4, 4.2], fov: 34, margin: 1.16, node: <BoardScene /> },
  { id: "osteo-cards", camera: [0, 0.4, 4.6], fov: 34, node: <BoneScene /> },
  { id: "trivia-en-vivo", camera: [0, 0.3, 4.4], fov: 34, node: <QuizScene /> },
  { id: "guardia", camera: [0, 0.2, 4.2], fov: 34, node: <MonitorScene /> }
];

export default function CoverStudio() {
  const refs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [status, setStatus] = useState("");
  const capture = async () => {
    for (const s of SCENES) {
      const c = refs.current[s.id];
      if (!c) continue;
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.9));
      if (!blob) continue;
      await fetch(`/__save-cover?name=${s.id}`, { method: "POST", body: blob });
    }
    setStatus("Portadas guardadas en public/covers");
  };
  return (
    <div className="container" style={{ padding: "24px 0" }}>
      <div className="row" style={{ marginBottom: 16 }}>
        <h2>Estudio de portadas</h2>
        <Button variant="primary" onClick={capture}>Capturar y guardar</Button>
        <span className="muted">{status}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 640px)", gap: 16 }}>
        {SCENES.map((s) => (
          <div key={s.id} style={{ width: 640, height: 400, borderRadius: 16, background: "#111a2d" }}>
            <Canvas
              shadows
              dpr={2}
              camera={{ position: s.camera, fov: s.fov ?? 34 }}
              gl={{ preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, alpha: true }}
              onCreated={({ gl }) => {
                gl.setClearColor(0x000000, 0);
                refs.current[s.id] = gl.domElement;
              }}
            >
              <Studio>
                <Suspense fallback={null}>
                  <Fit margin={s.margin ?? 1.25}>
                    <Center top>{s.node}</Center>
                  </Fit>
                </Suspense>
                <ContactShadows position={[0, 0, 0]} opacity={0.55} scale={8} blur={2.6} far={3} />
              </Studio>
            </Canvas>
          </div>
        ))}
      </div>
    </div>
  );
}

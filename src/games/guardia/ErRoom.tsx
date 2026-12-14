import { useMemo, useRef, useState, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { GuardiaCase, Region, Vitals } from "./cases";
import { HEAD, MY, REGION_SPOT, SPOTS, spotOf as liveSpot, type V3 } from "./sceneSpots";

/* ----------------------------------------------------------- texturas */

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat: number) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const tex = {
  floor: null as THREE.Texture | null,
  sheet: null as THREE.Texture | null
};

function floorTexture() {
  return (tex.floor ??= canvasTexture(
    512,
    (g, s) => {
      g.fillStyle = "#1d3049";
      g.fillRect(0, 0, s, s);
      // vinilo con motas
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.06)";
        g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
      g.strokeStyle = "rgba(140,170,210,0.18)";
      g.lineWidth = 3;
      for (let i = 0; i <= 2; i++) {
        g.beginPath();
        g.moveTo((i * s) / 2, 0);
        g.lineTo((i * s) / 2, s);
        g.moveTo(0, (i * s) / 2);
        g.lineTo(s, (i * s) / 2);
        g.stroke();
      }
    },
    7
  ));
}

function sheetTexture() {
  return (tex.sheet ??= canvasTexture(
    128,
    (g, s) => {
      g.fillStyle = "#eef3f8";
      g.fillRect(0, 0, s, s);
      g.strokeStyle = "rgba(120,140,170,0.08)";
      for (let i = 0; i < s; i += 4) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, s);
        g.stroke();
      }
    },
    6
  ));
}

/* ----------------------------------------------------------- materiales */

export const steel = new THREE.MeshStandardMaterial({ color: "#d4dbe5", roughness: 0.22, metalness: 0.9 });
export const darkSteel = new THREE.MeshStandardMaterial({ color: "#4b5563", roughness: 0.35, metalness: 0.7 });
const plasticWhite = new THREE.MeshStandardMaterial({ color: "#e8edf3", roughness: 0.45 });
const plasticGrey = new THREE.MeshStandardMaterial({ color: "#9aa6b5", roughness: 0.5 });
// plástico transparente sin `transmission` (evita una pasada extra de toda la escena en cada cuadro)
export const clearPlastic = new THREE.MeshPhysicalMaterial({ color: "#eef6ff", roughness: 0.15, transparent: true, opacity: 0.38, clearcoat: 1, clearcoatRoughness: 0.1, depthWrite: false });

/* --------------------------------------------------------------- luces */

export function Lights({ critical, shadowMap = 2048 }: { critical: boolean; shadowMap?: number }) {
  const alarm = useRef<THREE.PointLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  // al cambiar el tamaño hay que descartar el mapa de sombras para que se cree de nuevo
  useEffect(() => {
    const l = key.current;
    if (!l || !shadowMap) return;
    l.shadow.mapSize.set(shadowMap, shadowMap);
    l.shadow.map?.dispose();
    l.shadow.map = null;
  }, [shadowMap]);
  useFrame(({ clock }) => {
    if (alarm.current) alarm.current.intensity = critical ? 2.4 + Math.sin(clock.elapsedTime * 8) * 2.1 : 0;
  });
  return (
    <>
      <hemisphereLight args={["#e3eeff", "#0b1220", 0.55]} />
      <directionalLight
        ref={key}
        position={[2.4, 5, 2.4]}
        intensity={1.6}
        castShadow={shadowMap > 0}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
      />
      <directionalLight position={[-3, 2.5, 2.5]} intensity={0.35} color="#bfdbfe" />
      <spotLight position={[-0.3, 3.1, 0.5]} angle={0.55} penumbra={0.9} intensity={9} distance={6} decay={1.4} color="#fff8ec" />
      <pointLight ref={alarm} position={[-0.4, 2.2, 0.6]} color="#ef4444" distance={6} intensity={0} />
    </>
  );
}

/** Activa sombras en todo lo opaco (los equipos aparecen y desaparecen) */
export function ShadowSetter() {
  const scene = useThree((s) => s.scene);
  const n = useRef(0);
  useFrame(() => {
    if (n.current++ % 20) return;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material | THREE.Material[];
      const transparent = Array.isArray(mat) || mat.transparent;
      m.castShadow = !transparent && !m.userData.noShadow;
      m.receiveShadow = !transparent;
    });
  });
  return null;
}

/* ---------------------------------------------------------------- sala */

export function Room({ surgery, xray }: { surgery: boolean; xray: boolean }) {
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const lampLight = useRef<THREE.SpotLight>(null);
  useFrame(() => {
    if (lamp.current) lamp.current.emissiveIntensity = THREE.MathUtils.lerp(lamp.current.emissiveIntensity, surgery ? 2.4 : 0.1, 0.05);
    if (lampLight.current) lampLight.current.intensity = THREE.MathUtils.lerp(lampLight.current.intensity, surgery ? 14 : 0, 0.05);
  });
  const floor = useMemo(() => floorTexture(), []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={floor} roughness={0.32} metalness={0.05} />
      </mesh>
      {/* pared del fondo: zócalo, franja y pared */}
      <mesh position={[0, 2, -1.72]}>
        <planeGeometry args={[14, 4]} />
        <meshStandardMaterial color="#23374f" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.45, -1.71]}>
        <planeGeometry args={[14, 0.9]} />
        <meshStandardMaterial color="#1a2b41" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.91, -1.7]}>
        <boxGeometry args={[14, 0.05, 0.03]} />
        <meshStandardMaterial color="#2dd4bf" emissive="#2dd4bf" emissiveIntensity={0.45} />
      </mesh>
      {/* pared lateral detrás de la cabecera */}
      <mesh position={[-2.6, 2, 1]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[6, 4]} />
        <meshStandardMaterial color="#1f3149" roughness={0.92} />
      </mesh>
      <Headwall />
      <Clock />
      <Curtain />
      <CrashCart />
      <Cabinet />
      {/* negatoscopio: se enciende con la radiografía */}
      <group position={[0.75, 1.72, -1.68]}>
        <RoundedBox args={[0.92, 0.64, 0.05]} radius={0.02}>
          <meshStandardMaterial color="#334155" />
        </RoundedBox>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[0.84, 0.56]} />
          <meshStandardMaterial color={xray ? "#dbeafe" : "#18222f"} emissive={xray ? "#bfdbfe" : "#000"} emissiveIntensity={xray ? 0.9 : 0} />
        </mesh>
        {xray && <XrayFilm />}
      </group>
      {/* lámpara cialítica: se enciende al llamar a cirugía */}
      <group position={[-0.2, 2.8, 0]}>
        <mesh>
          <cylinderGeometry args={[0.02, 0.02, 0.6]} />
          <primitive object={darkSteel} attach="material" />
        </mesh>
        <mesh position={[0, -0.34, 0]}>
          <cylinderGeometry args={[0.3, 0.38, 0.1, 40]} />
          <meshStandardMaterial ref={lamp} color="#e2e8f0" emissive="#fff7d6" emissiveIntensity={0.1} />
        </mesh>
        <spotLight ref={lampLight} position={[0, -0.4, 0]} angle={0.5} penumbra={0.6} intensity={0} distance={4} color="#fffaf0" target-position={[-0.2, 0.8, 0]} />
      </group>
    </group>
  );
}

function Headwall() {
  return (
    <group position={[-1.55, 1.35, -1.67]}>
      <RoundedBox args={[1.5, 0.24, 0.08]} radius={0.02}>
        <primitive object={plasticWhite} attach="material" />
      </RoundedBox>
      <mesh position={[0, 0.115, 0.03]}>
        <boxGeometry args={[1.4, 0.015, 0.02]} />
        <meshStandardMaterial color="#fef9c3" emissive="#fef3c7" emissiveIntensity={1.2} />
      </mesh>
      {[
        ["#22c55e", -0.5],
        ["#f8fafc", -0.36],
        ["#facc15", -0.22]
      ].map(([c, x]) => (
        <group key={x} position={[x as number, -0.02, 0.045]}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.032, 0.032, 0.02, 20]} />
            <meshStandardMaterial color={c as string} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.012]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.012, 0.012, 0.01, 12]} />
            <primitive object={steel} attach="material" />
          </mesh>
        </group>
      ))}
      {[0.1, 0.22, 0.34, 0.46].map((x) => (
        <mesh key={x} position={[x, -0.02, 0.042]}>
          <boxGeometry args={[0.07, 0.06, 0.01]} />
          <primitive object={plasticGrey} attach="material" />
        </mesh>
      ))}
    </group>
  );
}

function Clock() {
  const min = useRef<THREE.Group>(null);
  const sec = useRef<THREE.Group>(null);
  useFrame(() => {
    const d = new Date();
    if (min.current) min.current.rotation.z = -((d.getMinutes() + d.getSeconds() / 60) / 60) * Math.PI * 2;
    if (sec.current) sec.current.rotation.z = -(d.getSeconds() / 60) * Math.PI * 2;
  });
  return (
    <group position={[-0.35, 2.4, -1.69]}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.17, 0.17, 0.03, 40]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.17, 0.012, 8, 40]} />
        <primitive object={darkSteel} attach="material" />
      </mesh>
      <group ref={min} position={[0, 0, 0.02]}>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.012, 0.12, 0.004]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>
      <group ref={sec} position={[0, 0, 0.024]}>
        <mesh position={[0, 0.065, 0]}>
          <boxGeometry args={[0.004, 0.13, 0.003]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      </group>
    </group>
  );
}

function Curtain() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.3, 2.2, 90, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(x * 38) * 0.035 + Math.sin(x * 9) * 0.02);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group position={[1.85, 0, -1.35]}>
      <mesh geometry={geo} position={[0, 1.35, 0]}>
        <meshStandardMaterial color="#7cc8bb" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 2.5, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.012, 0.012, 2.4]} />
        <primitive object={steel} attach="material" />
      </mesh>
    </group>
  );
}

function CrashCart() {
  return (
    <group position={[1.25, 0, -1.25]} rotation-y={-0.25}>
      <RoundedBox args={[0.55, 0.85, 0.45]} radius={0.03} position={[0, 0.52, 0]}>
        <meshStandardMaterial color="#dc2626" roughness={0.45} />
      </RoundedBox>
      {[0.3, 0.48, 0.66, 0.84].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0.226]}>
            <boxGeometry args={[0.5, 0.005, 0.005]} />
            <meshStandardMaterial color="#7f1d1d" />
          </mesh>
          <mesh position={[0, y - 0.07, 0.235]}>
            <boxGeometry args={[0.16, 0.02, 0.02]} />
            <primitive object={steel} attach="material" />
          </mesh>
        </group>
      ))}
      {/* desfibrilador */}
      <RoundedBox args={[0.38, 0.16, 0.3]} radius={0.02} position={[0, 1.03, 0]}>
        <meshStandardMaterial color="#facc15" roughness={0.5} />
      </RoundedBox>
      <mesh position={[0.06, 1.112, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.16, 0.11]} />
        <meshStandardMaterial color="#052e16" emissive="#22c55e" emissiveIntensity={0.25} />
      </mesh>
      {[-0.22, 0.22].flatMap((x) =>
        [-0.17, 0.17].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.045, z]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.04, 0.04, 0.03, 16]} />
            <primitive object={darkSteel} attach="material" />
          </mesh>
        ))
      )}
    </group>
  );
}

function Cabinet() {
  return (
    <group position={[-2.15, 0, -1.42]}>
      <RoundedBox args={[0.8, 1.0, 0.5]} radius={0.02} position={[0, 0.5, 0]}>
        <primitive object={plasticWhite} attach="material" />
      </RoundedBox>
      {[0.25, 0.55, 0.85].map((y) => (
        <mesh key={y} position={[0, y, 0.255]}>
          <boxGeometry args={[0.2, 0.02, 0.02]} />
          <primitive object={steel} attach="material" />
        </mesh>
      ))}
      {/* frascos sobre el mueble */}
      {[-0.25, -0.12, 0.05].map((x, i) => (
        <mesh key={x} position={[x, 1.07, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.14, 16]} />
          <meshStandardMaterial color={["#93c5fd", "#fca5a5", "#86efac"][i]} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function XrayFilm() {
  return (
    <group position={[0, 0, 0.035]}>
      <mesh>
        <planeGeometry args={[0.035, 0.46]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      {Array.from({ length: 6 }, (_, i) =>
        [-1, 1].map((side) => (
          <mesh key={`${i}${side}`} position={[side * 0.14, 0.17 - i * 0.065, 0]} rotation-z={side * -0.25}>
            <planeGeometry args={[0.22, 0.014]} />
            <meshBasicMaterial color="#f1f5f9" transparent opacity={0.85} />
          </mesh>
        ))
      )}
    </group>
  );
}

/* ------------------------------------------------------------- camilla */

export function Bed() {
  const sheet = useMemo(() => new THREE.MeshStandardMaterial({ map: sheetTexture(), roughness: 0.9 }), []);
  return (
    <group>
      {/* base con ruedas y columnas */}
      <RoundedBox args={[1.7, 0.06, 0.62]} radius={0.025} position={[0, 0.13, 0]}>
        <primitive object={darkSteel} attach="material" />
      </RoundedBox>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, 0.35, 0]}>
          <cylinderGeometry args={[0.055, 0.065, 0.42, 20]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} />
        </mesh>
      ))}
      {[-0.78, 0.78].flatMap((x) =>
        [-0.27, 0.27].map((z) => (
          <group key={`${x}${z}`} position={[x, 0.05, z]}>
            <mesh rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.05, 0.05, 0.035, 20]} />
              <meshStandardMaterial color="#111827" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <boxGeometry args={[0.03, 0.06, 0.05]} />
              <primitive object={steel} attach="material" />
            </mesh>
          </group>
        ))
      )}
      {/* plataforma */}
      <RoundedBox args={[2.06, 0.07, 0.86]} radius={0.03} position={[0, 0.6, 0]}>
        <primitive object={steel} attach="material" />
      </RoundedBox>
      {/* colchón con sábana y almohada */}
      <RoundedBox args={[2.0, 0.13, 0.8]} radius={0.055} smoothness={6} position={[0, MY - 0.065, 0]}>
        <primitive object={sheet} attach="material" />
      </RoundedBox>
      <RoundedBox args={[0.34, 0.1, 0.58]} radius={0.05} smoothness={6} position={[-0.85, MY + 0.03, 0]}>
        <meshStandardMaterial color="#f8fafc" roughness={0.95} />
      </RoundedBox>
      {/* cabecera y piecera */}
      <RoundedBox args={[0.05, 0.36, 0.84]} radius={0.02} position={[-1.05, 0.8, 0]}>
        <primitive object={plasticWhite} attach="material" />
      </RoundedBox>
      <RoundedBox args={[0.05, 0.26, 0.84]} radius={0.02} position={[1.05, 0.74, 0]}>
        <primitive object={plasticWhite} attach="material" />
      </RoundedBox>
      <mesh position={[1.08, 0.76, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.3, 0.16]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.5} />
      </mesh>
      {/* barandas laterales */}
      {[-0.45, 0.45].map((z) => (
        <group key={z}>
          {[-0.85, -0.2].map((x) => (
            <mesh key={x} position={[x, MY + 0.03, z]}>
              <cylinderGeometry args={[0.012, 0.012, 0.2]} />
              <primitive object={steel} attach="material" />
            </mesh>
          ))}
          <mesh position={[-0.525, MY + 0.13, z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.016, 0.016, 0.7]} />
            <primitive object={steel} attach="material" />
          </mesh>
          <mesh position={[-0.525, MY + 0.06, z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.008, 0.008, 0.66]} />
            <primitive object={steel} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------- monitor */

const gauss = (x: number, m: number, w: number) => Math.exp(-(((x - m) / w) ** 2));
const ecgAt = (ph: number) => 0.12 * gauss(ph, 0.1, 0.025) - 0.12 * gauss(ph, 0.225, 0.008) + gauss(ph, 0.25, 0.01) - 0.25 * gauss(ph, 0.272, 0.01) + 0.28 * gauss(ph, 0.46, 0.045);
const plethAt = (ph: number) => 0.75 * gauss(ph, 0.4, 0.11) + 0.25 * gauss(ph, 0.62, 0.05);

/** Monitor de signos vitales dibujado en un canvas (trazos reales de ECG y pletismografía) */
export function Monitor({ vitals, critical }: { vitals: Vitals; critical: boolean }) {
  const [{ canvas, texture }] = useState(() => {
    const cv = document.createElement("canvas");
    cv.width = 640;
    cv.height = 400;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { canvas: cv, texture: t };
  });
  const s = useRef({ x: 0, acc: 0, ecg: new Float32Array(400), pl: new Float32Array(400), phase: 0 });
  const v = useRef(vitals);
  v.current = vitals;
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ clock }, dt) => {
    const st = s.current;
    st.acc += dt;
    if (st.acc < 1 / 30) return;
    const step = st.acc;
    st.acc = 0;
    const { hr, spo2, sbp, dbp, rr, temp } = v.current;
    const W = 400;
    const n = Math.max(1, Math.round(step * 150));
    for (let k = 0; k < n; k++) {
      st.x = (st.x + 1) % W;
      st.phase = (st.phase + hr / 60 / 150) % 1;
      st.ecg[st.x] = ecgAt(st.phase);
      st.pl[st.x] = plethAt(st.phase);
    }
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#02060f";
    g.fillRect(0, 0, 640, 400);
    // cuadrícula tenue
    g.strokeStyle = "rgba(34,197,94,0.07)";
    g.lineWidth = 1;
    for (let x = 20; x < 420; x += 25) {
      g.beginPath();
      g.moveTo(x, 50);
      g.lineTo(x, 380);
      g.stroke();
    }
    // cabecera
    const blink = critical && Math.floor(clock.elapsedTime * 2) % 2 === 0;
    g.fillStyle = blink ? "#b91c1c" : "#0f1b2e";
    g.fillRect(0, 0, 640, 40);
    g.fillStyle = "#e2e8f0";
    g.font = "600 20px system-ui, sans-serif";
    g.fillText(critical ? "⚠ ALARMA · PACIENTE CRÍTICO" : "MONITOR · EMERGENCIA", 16, 27);
    const trace = (arr: Float32Array, y0: number, amp: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.shadowColor = color;
      g.shadowBlur = 8;
      g.beginPath();
      let pen = false;
      for (let i = 0; i < W; i++) {
        const gap = (i - st.x + W) % W;
        if (gap > 0 && gap < 14) {
          pen = false;
          continue;
        }
        const y = y0 - arr[i] * amp;
        const x = 20 + i;
        if (!pen) g.moveTo(x, y);
        else g.lineTo(x, y);
        pen = true;
      }
      g.stroke();
      g.shadowBlur = 0;
    };
    g.fillStyle = "#4ade80";
    g.font = "600 16px system-ui";
    g.fillText("II", 22, 68);
    trace(st.ecg, 165, 95, "#4ade80");
    g.fillStyle = "#22d3ee";
    g.fillText("Pleth", 22, 230);
    trace(st.pl, 330, 80, "#22d3ee");
    // números
    const num = (label: string, value: string, unit: string, x: number, y: number, color: string, size: number) => {
      g.fillStyle = color;
      g.font = "700 15px system-ui";
      g.fillText(label, x, y - size + 4);
      g.font = `700 ${size}px system-ui`;
      g.fillText(value, x, y + 10);
      g.font = "500 13px system-ui";
      g.globalAlpha = 0.7;
      g.fillText(unit, x + g.measureText(value).width * 0 + 2, y + 30);
      g.globalAlpha = 1;
    };
    num("FC", String(hr), "lpm", 440, 105, hr > 120 || hr < 50 ? "#f87171" : "#4ade80", 64);
    num("SpO₂", String(spo2), "%", 440, 205, spo2 < 92 ? "#f87171" : "#22d3ee", 56);
    num("PA", `${sbp}/${dbp}`, "mmHg", 440, 295, sbp < 90 || sbp > 160 ? "#f87171" : "#fb7185", 38);
    num("FR", String(rr), "rpm", 440, 370, rr > 24 || rr < 10 ? "#f87171" : "#facc15", 34);
    num("T°", temp.toFixed(1), "°C", 560, 370, temp >= 38 ? "#fb923c" : "#e2e8f0", 30);
    texture.needsUpdate = true;
  });

  return (
    <group position={[-1.38, 1.5, -0.95]} rotation-y={0.62}>
      <mesh position={[0, -0.75, -0.02]}>
        <cylinderGeometry args={[0.02, 0.02, 1.5]} />
        <primitive object={darkSteel} attach="material" />
      </mesh>
      <mesh position={[0, -1.49, -0.02]}>
        <cylinderGeometry args={[0.22, 0.22, 0.03, 5]} />
        <primitive object={darkSteel} attach="material" />
      </mesh>
      <RoundedBox args={[0.66, 0.44, 0.08]} radius={0.03}>
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.042]}>
        <planeGeometry args={[0.6, 0.375]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------- tratamientos */

type Route = "iv" | "im" | "o2" | "neb" | "po" | "proc";
export const TREAT_FX: Record<string, { route: Route; spot: V3; color?: string }> = {
  oxigeno: { route: "o2", spot: SPOTS.mouth },
  salbutamol: { route: "neb", spot: SPOTS.mouth },
  ipratropio: { route: "neb", spot: SPOTS.mouth },
  adrenalina_im: { route: "im", spot: [HEAD[0] + 1.18, 0.86, 0.14] },
  aspirina: { route: "po", spot: SPOTS.mouth },
  nitro: { route: "po", spot: SPOTS.mouth },
  descompresion: { route: "proc", spot: [-0.58, 0.96, -0.1] },
  masaje: { route: "proc", spot: SPOTS.uterus },
  cirugia: { route: "proc", spot: SPOTS.abdomen },
  reperfusion: { route: "proc", spot: SPOTS.heart },
  detener_transfusion: { route: "proc", spot: SPOTS.ivSite },
  fluidos: { route: "iv", spot: SPOTS.ivSite, color: "#bfe6ff" },
  antibiotico: { route: "iv", spot: SPOTS.ivSite, color: "#fde68a" },
  insulina: { route: "iv", spot: SPOTS.ivSite, color: "#e9d5ff" },
  dextrosa: { route: "iv", spot: SPOTS.ivSite, color: "#fef9c3" },
  potasio: { route: "iv", spot: SPOTS.ivSite, color: "#fed7aa" },
  bicarbonato: { route: "iv", spot: SPOTS.ivSite, color: "#e2e8f0" },
  vasopresor: { route: "iv", spot: SPOTS.ivSite, color: "#fecaca" },
  magnesio: { route: "iv", spot: SPOTS.ivSite, color: "#bbf7d0" },
  oxitocina: { route: "iv", spot: SPOTS.ivSite, color: "#fbcfe8" },
  tranexamico: { route: "iv", spot: SPOTS.ivSite, color: "#ddd6fe" },
  trombolisis: { route: "iv", spot: SPOTS.ivSite, color: "#c7d2fe" },
  heparina: { route: "iv", spot: SPOTS.ivSite, color: "#cffafe" },
  corticoide: { route: "iv", spot: SPOTS.ivSite, color: "#fef3c7" },
  antihistaminico: { route: "iv", spot: SPOTS.ivSite, color: "#dcfce7" },
  antihipertensivo: { route: "iv", spot: SPOTS.ivSite, color: "#ffe4e6" },
  betabloqueador: { route: "iv", spot: SPOTS.ivSite, color: "#fee2e2" },
  furosemida: { route: "iv", spot: SPOTS.ivSite, color: "#e0f2fe" },
  naloxona: { route: "iv", spot: SPOTS.ivSite, color: "#d1fae5" },
  diazepam: { route: "iv", spot: SPOTS.ivSite, color: "#f3e8ff" },
  paracetamol: { route: "iv", spot: SPOTS.ivSite, color: "#f1f5f9" }
};

const LAB_EXAMS: Record<string, string> = {
  hemograma: "#a855f7",
  electrolitos: "#facc15",
  lactato: "#9ca3af",
  troponina: "#f97316",
  coagulacion: "#38bdf8",
  funcion_hepatica: "#eab308",
  bhcg: "#f472b6",
  hemocultivos: "#1f2937",
  gases: "#22c55e",
  orina: "#fde047"
};

const EXAM_SPOT: Record<string, V3> = {
  ecg: SPOTS.lungs,
  glucosa: SPOTS.hand,
  rx_torax: SPOTS.lungs,
  eco_fast: SPOTS.abdomen,
  eco_obstetrica: SPOTS.uterus,
  tac_cerebral: SPOTS.face
};

export function spotOf(ref: string): V3 {
  const [kind, id] = ref.split(":");
  if (kind === "explore") return REGION_SPOT[id as Region] ?? REGION_SPOT.torax;
  if (kind === "treat") return TREAT_FX[id]?.spot ?? SPOTS.ivSite;
  return EXAM_SPOT[id] ?? SPOTS.ivSite;
}

/* ---------------------------------------------- equipos según acciones */

export function Equipment({ c, exams, treatments }: { c: GuardiaCase; exams: string[]; treatments: string[] }) {
  const ivBags = treatments.filter((t) => TREAT_FX[t]?.route === "iv").slice(-6);
  const transfusing = !!c.scene?.transfusion && !treatments.includes("detener_transfusion");
  const bags = [...(transfusing ? [{ id: "sangre", color: "#b91c1c" }] : []), ...ivBags.map((id) => ({ id, color: TREAT_FX[id].color ?? "#bfe6ff" }))];
  const labs = exams.filter((e) => e in LAB_EXAMS);
  const hasO2 = treatments.includes("oxigeno");
  const hasNeb = treatments.includes("salbutamol") || treatments.includes("ipratropio");
  const echo = exams.includes("eco_fast") || exams.includes("eco_obstetrica");
  return (
    <group>
      <IvPole bags={bags} />
      {bags.length > 0 && <Cannula />}
      {exams.includes("ecg") && <Electrodes />}
      {(hasO2 || hasNeb) && <Mask neb={hasNeb} />}
      {exams.includes("glucosa") && <Glucometer />}
      {labs.length > 0 && <LabRack labs={labs} />}
      {echo && <EchoCart />}
      {treatments.includes("descompresion") && <Needle />}
      {(treatments.includes("reperfusion") || treatments.includes("trombolisis")) && <HeartGlow />}
      {exams.includes("tac_cerebral") && <CtRing />}
      {treatments.includes("masaje") && <MassageHands />}
    </group>
  );
}

const POLE: V3 = [-1.2, 0, 0.56];

function IvPole({ bags }: { bags: { id: string; color: string }[] }) {
  return (
    <group position={POLE}>
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.013, 0.013, 1.9]} />
        <primitive object={steel} attach="material" />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.025, 5]} />
        <primitive object={darkSteel} attach="material" />
      </mesh>
      <mesh position={[0, 1.88, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.008, 0.008, 0.42]} />
        <primitive object={steel} attach="material" />
      </mesh>
      {/* bomba de infusión */}
      <RoundedBox args={[0.12, 0.16, 0.1]} radius={0.015} position={[0.06, 1.1, 0]}>
        <primitive object={plasticWhite} attach="material" />
      </RoundedBox>
      <mesh position={[0.121, 1.12, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.07, 0.04]} />
        <meshStandardMaterial color="#0c4a6e" emissive="#38bdf8" emissiveIntensity={bags.length ? 0.8 : 0.1} />
      </mesh>
      {bags.map((b, i) => (
        <IvBag key={b.id} color={b.color} slot={i} />
      ))}
    </group>
  );
}

function IvBag({ color, slot }: { color: string; slot: number }) {
  const g = useRef<THREE.Group>(null);
  const pos: V3 = [(slot % 2 === 0 ? 1 : -1) * 0.02, 1.68 - Math.floor(slot / 2) * 0.04, (slot % 3) * 0.13 - 0.13];
  useFrame((_, dt) => {
    if (g.current) g.current.position.y = THREE.MathUtils.damp(g.current.position.y, pos[1], 6, dt);
  });
  const tube = useMemo(() => {
    const end = new THREE.Vector3(SPOTS.ivSite[0] - POLE[0], SPOTS.ivSite[1] - POLE[1] + 0.012, SPOTS.ivSite[2] - POLE[2]);
    const start = new THREE.Vector3(pos[0], pos[1] - 0.17, pos[2]);
    const curve = new THREE.CatmullRomCurve3([start, new THREE.Vector3(start.x + 0.08, 1.05, start.z + 0.04), new THREE.Vector3(end.x - 0.35, end.y + 0.2, end.z + 0.05), end]);
    return new THREE.TubeGeometry(curve, 48, 0.0035, 6, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot]);
  return (
    <group>
      <group ref={g} position={[pos[0], pos[1] + 0.4, pos[2]]}>
        <RoundedBox args={[0.035, 0.22, 0.12]} radius={0.015}>
          <primitive object={clearPlastic} attach="material" />
        </RoundedBox>
        <mesh position={[0, -0.03, 0]}>
          <boxGeometry args={[0.025, 0.14, 0.1]} />
          <meshStandardMaterial color={color} transparent opacity={0.85} roughness={0.2} />
        </mesh>
        {/* cámara de goteo */}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.05, 12]} />
          <primitive object={clearPlastic} attach="material" />
        </mesh>
      </group>
      <mesh geometry={tube}>
        <meshStandardMaterial color="#e2e8f0" transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

/** Catéter venoso fijado con tela en el antebrazo */
function Cannula() {
  return (
    <group position={[SPOTS.ivSite[0], SPOTS.ivSite[1] + 0.006, SPOTS.ivSite[2]]}>
      <mesh scale={[1, 0.15, 1]}>
        <boxGeometry args={[0.05, 0.02, 0.04]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.8} />
      </mesh>
      <mesh position={[-0.01, 0.006, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.004, 0.004, 0.03, 10]} />
        <meshStandardMaterial color="#22c55e" />
      </mesh>
    </group>
  );
}

function Electrodes() {
  const pts: V3[] = [
    [-0.6, 0.965, 0.12],
    [-0.6, 0.965, -0.12],
    [-0.44, 0.972, -0.05],
    [-0.3, 0.962, 0.12],
    [-0.3, 0.962, -0.12]
  ];
  const colors = ["#f8fafc", "#111827", "#ef4444", "#22c55e", "#facc15"];
  return (
    <group>
      {pts.map((p, i) => (
        <group key={i} position={p}>
          <mesh>
            <cylinderGeometry args={[0.02, 0.02, 0.005, 20]} />
            <meshStandardMaterial color="#f1f5f9" />
          </mesh>
          <mesh position={[0, 0.007, 0]}>
            <sphereGeometry args={[0.007, 10, 10]} />
            <meshStandardMaterial color={colors[i]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Mask({ neb }: { neb: boolean }) {
  const mist = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!mist.current) return;
    mist.current.children.forEach((m, i) => {
      const t = (clock.elapsedTime * 0.6 + i / 8) % 1;
      m.position.set(0.02 + Math.sin(i * 2.3) * 0.03, 0.04 + t * 0.18, Math.cos(i * 1.7) * 0.04);
      m.scale.setScalar(0.4 + t);
      ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - t);
    });
  });
  // sobre nariz y boca del avatar cargado (medidos en su piel), sin tapar los ojos
  const nose = liveSpot("nose");
  const mouth = liveSpot("mouth");
  const at: V3 = [(nose[0] + mouth[0]) / 2 + 0.006, Math.max(nose[1], mouth[1]) - 0.022, 0];
  const tube = useMemo(() => {
    // sale por arriba de la mascarilla, pasa sobre la frente y va a la toma de la pared
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(at[0] + 0.012, at[1] + 0.04, 0),
      new THREE.Vector3(at[0] - 0.02, at[1] + 0.1, 0.01),
      new THREE.Vector3(at[0] - 0.22, at[1] + 0.08, -0.08),
      new THREE.Vector3(-1.3, 1.0, -0.6),
      new THREE.Vector3(-2.05, 1.33, -1.62)
    ]);
    return new THREE.TubeGeometry(curve, 64, 0.006, 6, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at[0], at[1]]);
  return (
    <group>
      <group position={at}>
        {/* cúpula que cubre nariz y boca (abierta hacia la cara) */}
        <mesh scale={[0.62, 0.55, 0.72]} renderOrder={5}>
          <sphereGeometry args={[0.07, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial color={neb ? "#bfdbfe" : "#bbf7d0"} transparent opacity={0.38} roughness={0.08} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        {/* elástico: baja por las mejillas y rodea la nuca (oculto bajo la cabeza) */}
        <mesh position={[0, -0.095, 0]} rotation-y={Math.PI / 2} scale={[0.82, 1, 1]}>
          <torusGeometry args={[0.1, 0.0025, 6, 48]} />
          <meshStandardMaterial color="#86efac" />
        </mesh>
        {neb && (
          <group ref={mist}>
            {Array.from({ length: 8 }, (_, i) => (
              <mesh key={i}>
                <sphereGeometry args={[0.025, 8, 8]} />
                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.3} depthWrite={false} />
              </mesh>
            ))}
          </group>
        )}
      </group>
      <mesh geometry={tube}>
        <meshStandardMaterial color={neb ? "#93c5fd" : "#86efac"} transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

function Glucometer() {
  return (
    <group position={[0.14, MY + 0.015, 0.34]} rotation-y={-0.4}>
      <RoundedBox args={[0.1, 0.03, 0.06]} radius={0.01}>
        <meshStandardMaterial color="#334155" />
      </RoundedBox>
      <mesh position={[0, 0.016, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.06, 0.035]} />
        <meshStandardMaterial color="#a7f3d0" emissive="#34d399" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

function LabRack({ labs }: { labs: string[] }) {
  return (
    <group position={[0.7, 0, -0.8]}>
      <RoundedBox args={[0.5, 0.04, 0.32]} radius={0.01} position={[0, 0.8, 0]}>
        <primitive object={steel} attach="material" />
      </RoundedBox>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.8]} />
        <primitive object={steel} attach="material" />
      </mesh>
      <RoundedBox args={[0.42, 0.06, 0.08]} radius={0.01} position={[0, 0.85, 0]}>
        <primitive object={plasticWhite} attach="material" />
      </RoundedBox>
      {labs.slice(0, 8).map((id, i) => (
        <Tube key={id} color={LAB_EXAMS[id]} x={-0.18 + i * 0.05} blood={id !== "orina"} />
      ))}
    </group>
  );
}

function Tube({ color, x, blood }: { color: string; x: number; blood: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.position.y = THREE.MathUtils.damp(g.current.position.y, 0.93, 8, dt);
  });
  return (
    <group ref={g} position={[x, 1.3, 0]}>
      <mesh>
        <cylinderGeometry args={[0.012, 0.012, 0.12, 12]} />
        <primitive object={clearPlastic} attach="material" />
      </mesh>
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.07, 12]} />
        <meshStandardMaterial color={blood ? "#991b1b" : "#facc15"} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.025, 12]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}

function EchoCart() {
  const screen = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (screen.current) screen.current.emissiveIntensity = 0.6 + Math.sin(clock.elapsedTime * 3) * 0.15;
  });
  return (
    <group>
      <group position={[0.2, 0, 0.9]} rotation-y={Math.PI + 0.3}>
        <RoundedBox args={[0.36, 0.7, 0.3]} radius={0.03} position={[0, 0.45, 0]}>
          <primitive object={plasticWhite} attach="material" />
        </RoundedBox>
        <RoundedBox args={[0.34, 0.24, 0.03]} radius={0.01} position={[0, 1.0, -0.05]} rotation-x={-0.2}>
          <meshStandardMaterial color="#1e293b" />
        </RoundedBox>
        <mesh position={[0, 1.0, -0.068]} rotation-x={-0.2} rotation-y={Math.PI}>
          <planeGeometry args={[0.3, 0.2]} />
          <meshStandardMaterial ref={screen} color="#0f172a" emissive="#94a3b8" emissiveIntensity={0.6} />
        </mesh>
      </group>
      <mesh position={[SPOTS.abdomen[0] + 0.05, SPOTS.abdomen[1] + 0.03, 0.1]} rotation-z={0.4}>
        <capsuleGeometry args={[0.018, 0.07, 4, 10]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
    </group>
  );
}

function Needle() {
  return (
    <group position={[-0.58, 0.955, -0.1]} rotation-x={0.3}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.003, 0.003, 0.08]} />
        <primitive object={steel} attach="material" />
      </mesh>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.03, 12]} />
        <meshStandardMaterial color="#f97316" />
      </mesh>
    </group>
  );
}

function HeartGlow() {
  const m = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!m.current) return;
    const beat = Math.pow(Math.max(0, Math.sin(clock.elapsedTime * 7)), 8);
    m.current.scale.setScalar(1 + beat * 0.25);
  });
  return (
    <mesh ref={m} position={[SPOTS.heart[0], SPOTS.heart[1] + 0.01, SPOTS.heart[2]]} renderOrder={10}>
      <sphereGeometry args={[0.04, 16, 12]} />
      <meshBasicMaterial color="#fb7185" transparent opacity={0.7} depthTest={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

function MassageHands() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (g.current) g.current.position.y = SPOTS.uterus[1] + 0.03 + Math.sin(clock.elapsedTime * 5) * 0.012;
  });
  return (
    <group ref={g} position={[SPOTS.uterus[0], SPOTS.uterus[1] + 0.03, 0]}>
      {[-0.07, 0.07].map((z) => (
        <mesh key={z} position={[0, 0, z]} scale={[1.4, 0.45, 1]}>
          <sphereGeometry args={[0.05, 16, 12]} />
          <meshStandardMaterial color="#7c6ee6" roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

function CtRing() {
  const g = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  useFrame(({ clock }) => {
    if (!g.current) return;
    if (t0.current === null) t0.current = clock.elapsedTime;
    const t = clock.elapsedTime - t0.current;
    const k = t < 1.2 ? t / 1.2 : t < 2.6 ? 1 : Math.max(0, 1 - (t - 2.6) / 1.2);
    g.current.position.x = -1.75 + k * 0.9;
    g.current.visible = t < 3.9;
  });
  return (
    <group ref={g} position={[-1.75, HEAD[1], 0]}>
      <mesh rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.42, 0.09, 16, 48]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} />
      </mesh>
      <mesh rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.34, 0.012, 8, 48]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

/* ----------------------------------------------- pulso de cada acción */

export type PulseTone = "good" | "bad" | "info" | "result";
export interface ScenePulse {
  id: number;
  ref: string;
  tone: PulseTone;
}
const TONE_COLOR: Record<PulseTone, string> = { good: "#4ade80", bad: "#f87171", info: "#94a3b8", result: "#38bdf8" };

/** Onda que marca dónde actuó la última decisión (verde ayudó, rojo dañó, azul resultado) */
export function Pulse({ pulse }: { pulse: ScenePulse | null }) {
  const ring = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const start = useRef(0);
  const [cur, setCur] = useState<ScenePulse | null>(null);
  useEffect(() => {
    if (pulse) {
      setCur(pulse);
      start.current = performance.now();
    }
  }, [pulse?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    if (!ring.current || !mat.current || !cur) return;
    const t = (performance.now() - start.current) / 1200;
    ring.current.scale.setScalar(0.2 + t * 2.2);
    mat.current.opacity = Math.max(0, 0.9 * (1 - t));
    ring.current.visible = t < 1;
  });
  if (!cur) return null;
  const at = spotOf(cur.ref);
  return (
    <mesh ref={ring} position={[at[0], at[1] + 0.06, at[2]]} rotation-x={-Math.PI / 2} renderOrder={12}>
      <ringGeometry args={[0.08, 0.1, 48]} />
      <meshBasicMaterial ref={mat} color={TONE_COLOR[cur.tone]} transparent depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { GuardiaCase, Vitals } from "./cases";
import type { Look } from "./signs";
import { HEAD, HEAD_R, HIP, MY, SHOULDER, SPOTS, type V3 } from "./sceneSpots";
import { clearPlastic, steel } from "./ErRoom";

/**
 * Paciente modelado por código. Respira a su FR, cambia de color según perfusión,
 * oxigenación y fiebre, y muestra los signos del examen físico de su caso.
 */

const SKIN = new THREE.Color("#d9a383");
const PALE = new THREE.Color("#d6cdc7");
const CYAN = new THREE.Color("#9fb0cb");
const FLUSH = new THREE.Color("#e8907a");
const LIP = new THREE.Color("#b8625a");
const LIP_BLUE = new THREE.Color("#5d6fa6");
const LIP_DRY = new THREE.Color("#c9a196");

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);

function rand(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

let gownTex: THREE.Texture | null = null;
let blanketTex: THREE.Texture | null = null;
function pattern(base: string, draw: (g: CanvasRenderingContext2D) => void, rep: number) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  draw(g);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function gownTexture() {
  return (gownTex ??= pattern(
    "#8db6dc",
    (g) => {
      g.fillStyle = "#7099c4";
      for (let y = 0; y < 128; y += 16)
        for (let x = (y / 16) % 2 ? 8 : 0; x < 128; x += 16) {
          g.beginPath();
          g.moveTo(x, y - 3);
          g.lineTo(x + 3, y);
          g.lineTo(x, y + 3);
          g.lineTo(x - 3, y);
          g.fill();
        }
    },
    3
  ));
}
function blanketTexture() {
  return (blanketTex ??= pattern(
    "#5b89d3",
    (g) => {
      g.strokeStyle = "rgba(255,255,255,0.07)";
      g.lineWidth = 2;
      for (let i = 0; i < 128; i += 6) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, 128);
        g.stroke();
      }
      g.strokeStyle = "rgba(0,0,0,0.08)";
      for (let i = 3; i < 128; i += 6) {
        g.beginPath();
        g.moveTo(0, i);
        g.lineTo(128, i);
        g.stroke();
      }
    },
    5
  ));
}

function useMats(female: boolean) {
  return useMemo(() => {
    const skin = new THREE.MeshPhysicalMaterial({ color: SKIN.clone(), roughness: 0.52, sheen: 0.5, sheenColor: new THREE.Color("#ff9a7a"), sheenRoughness: 0.5 });
    return {
      skin,
      hand: skin.clone(),
      lips: new THREE.MeshStandardMaterial({ color: LIP.clone(), roughness: 0.35 }),
      gown: new THREE.MeshStandardMaterial({ map: gownTexture(), roughness: 0.85 }),
      gownTrim: new THREE.MeshStandardMaterial({ color: "#dbeafe", roughness: 0.85 }),
      hair: new THREE.MeshStandardMaterial({ color: female ? "#3b2416" : "#211a16", roughness: 0.75 }),
      dark: new THREE.MeshStandardMaterial({ color: "#2a1a14", roughness: 0.6 }),
      sweat: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transmission: 0.95, transparent: true, opacity: 0.75, clearcoat: 1, thickness: 0.003 }),
      glove: new THREE.MeshStandardMaterial({ color: "#7c6ee6", roughness: 0.45 })
    };
  }, [female]);
}
type Mats = ReturnType<typeof useMats>;
type Breath = React.RefObject<number>;

export interface PatientProps {
  c: GuardiaCase;
  stability: number;
  vitals: Vitals;
  looks: Set<Look>;
  focus: Look | null;
  headExamined: boolean;
  uncovered: boolean;
}

export function ErPatient({ c, stability, vitals, looks, focus, headExamined, uncovered }: PatientProps) {
  const female = c.patient.sex === "F";
  const pregnant = !!c.scene?.pregnant;
  const m = useMats(female);
  const chest = useRef<THREE.Group>(null);
  const belly = useRef<THREE.Group>(null);
  const breath = useRef(0);

  const skinTarget = useMemo(() => {
    const col = SKIN.clone();
    col.lerp(PALE, clamp01((60 - stability) / 60) * 0.75);
    if (looks.has("sweat")) col.lerp(PALE, 0.35);
    col.lerp(CYAN, clamp01((94 - vitals.spo2) / 18) * 0.7);
    col.lerp(FLUSH, clamp01((vitals.temp - 37.8) / 1.6) * 0.6);
    return col;
  }, [stability, vitals.spo2, vitals.temp, looks]);
  const handTarget = useMemo(() => (looks.has("cyanosis") ? skinTarget.clone().lerp(CYAN, 0.75) : skinTarget), [skinTarget, looks]);
  const lipTarget = useMemo(() => {
    const col = LIP.clone().lerp(LIP_BLUE, clamp01((93 - vitals.spo2) / 15));
    if (looks.has("dry-mucosa") || looks.has("pale-mucosa")) col.lerp(LIP_DRY, 0.7);
    if (looks.has("lips-swollen")) col.lerp(new THREE.Color("#c4505f"), 0.5);
    return col;
  }, [vitals.spo2, looks]);

  const amp = looks.has("lungs-kussmaul") ? 0.17 : looks.has("lungs-shallow") || vitals.rr < 8 ? 0.025 : vitals.rr > 28 ? 0.06 : 0.08;

  useFrame(({ clock }, dt) => {
    const k = Math.min(1, dt * 2);
    m.skin.color.lerp(skinTarget, k);
    m.hand.color.lerp(handTarget, k);
    m.lips.color.lerp(lipTarget, k);
    const b = Math.max(0, Math.sin(clock.elapsedTime * Math.PI * 2 * (vitals.rr / 60)));
    breath.current = b;
    if (chest.current) chest.current.scale.y = 1 + b * amp;
    if (belly.current) belly.current.scale.y = 1 + b * amp * 0.45;
  });

  return (
    <group>
      <Head m={m} female={female} looks={looks} focus={focus} open={headExamined} breath={breath} />
      <Neck m={m} looks={looks} breath={breath} />
      {/* tórax con bata: el origen está en el colchón para que respire hacia arriba */}
      <group ref={chest} position={[-0.45, MY, 0]}>
        {/* hombros / parte superior del torso que conecta con cuello y mangas */}
        <mesh material={m.gown} position={[-0.12, 0.09, 0]} rotation-x={Math.PI / 2} scale={[0.78, 1, 0.44]}>
          <capsuleGeometry args={[0.145, 0.2, 12, 32]} />
        </mesh>
        {/* caja torácica principal */}
        <mesh material={m.gown} position={[0.02, 0.098, 0]} rotation-z={Math.PI / 2} scale={[0.48, 1, 1.04]}>
          <capsuleGeometry args={[0.185, 0.16, 12, 40]} />
        </mesh>
        {/* escote en V de la bata: piel al ras del pecho + ribete del cuello */}
        <mesh material={m.skin} position={[-0.185, 0.142, 0]} rotation-z={0.22} scale={[0.9, 0.2, 0.85]}>
          <cylinderGeometry args={[0.055, 0.072, 0.04, 24]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={m.gownTrim} position={[-0.18, 0.152, s * 0.036]} rotation={[s * 0.25, s * 0.42, Math.PI / 2 + 0.18]}>
            <capsuleGeometry args={[0.008, 0.095, 6, 12]} />
          </mesh>
        ))}
      </group>
      <group ref={belly} position={[-0.08, MY, 0]}>
        {/* abdomen continuo entre tórax y pelvis */}
        <mesh material={m.gown} position={[-0.03, 0.09, 0]} rotation-z={Math.PI / 2} scale={[0.47, 1, 0.96]}>
          <capsuleGeometry args={[0.165, 0.24, 12, 40]} />
        </mesh>
        {pregnant && (
          <mesh material={m.gown} position={[0.02, 0.125, 0]} scale={[1.08, 0.76, 0.94]}>
            <sphereGeometry args={[0.185, 40, 28]} />
          </mesh>
        )}
      </group>
      {/* pelvis y falda de la bata */}
      <mesh material={m.gown} position={[0.16, MY + 0.084, 0]} rotation-z={Math.PI / 2} scale={[0.46, 1, 1.02]}>
        <capsuleGeometry args={[0.165, 0.14, 12, 32]} />
      </mesh>
      <Arm side={1} m={m} looks={looks} focus={focus} hr={vitals.hr} />
      <Arm side={-1} m={m} looks={looks} focus={focus} hr={vitals.hr} />
      <Leg side={1} m={m} looks={looks} focus={focus} />
      <Leg side={-1} m={m} looks={looks} focus={focus} />
      <Blanket uncovered={uncovered} />
    </group>
  );
}

/* ---------------------------------------------------------------- cabeza */

/** Altura de la superficie de la cabeza sobre su centro para un punto (dx, dz) */
const surf = (dx: number, dz: number, lift = 0) => Math.sqrt(Math.max(0, HEAD_R * HEAD_R - dx * dx - dz * dz)) + lift;

function Head({ m, female, looks, focus, open, breath }: { m: Mats; female: boolean; looks: Set<Look>; focus: Look | null; open: boolean; breath: Breath }) {
  const pupils = useRef<(THREE.Mesh | null)[]>([]);
  const light = useRef<THREE.Group>(null);
  const nostrils = useRef<THREE.Group>(null);
  const pupilLook = looks.has("pupils-pinpoint") ? "pinpoint" : looks.has("pupils-dilated") ? "dilated" : "normal";
  const penlight = !!focus?.startsWith("pupils");
  const sclera = looks.has("jaundice") ? "#e3c766" : "#f4f1ec";
  const swollen = looks.has("lips-swollen");
  const droop = looks.has("facial-droop");
  const edema = looks.has("face-edema");

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const side = Math.floor(t / 1.6) % 2 === 0 ? 1 : -1;
    const lit = penlight && t % 1.6 > 0.3;
    if (light.current) {
      light.current.visible = penlight;
      light.current.position.z = side * 0.037;
    }
    const target = pupilLook === "pinpoint" ? 0.0016 : pupilLook === "dilated" ? 0.0088 : lit ? 0.0024 : 0.0048;
    for (const pm of pupils.current) {
      if (!pm) continue;
      pm.scale.setScalar(THREE.MathUtils.lerp(pm.scale.x, target / 0.005, 0.12));
    }
    if (nostrils.current) nostrils.current.scale.setScalar(looks.has("nasal-flaring") ? 1 + breath.current * 0.9 : 1);
  });

  const eyes = [-0.037, 0.037];
  return (
    <group position={HEAD} scale={edema ? [1, 1.02, 1.06] : 1}>
      {/* cráneo ligeramente ovalado */}
      <mesh material={m.skin} scale={[1.06, 0.98, 0.94]}>
        <sphereGeometry args={[HEAD_R, 56, 40]} />
      </mesh>
      {/* mandíbula y mentón suaves */}
      <mesh material={m.skin} position={[0.052, 0.012, 0]} scale={[0.92, 0.72, 0.96]}>
        <sphereGeometry args={[0.056, 32, 24]} />
      </mesh>
      {/* pómulos sutiles */}
      {[-1, 1].map((s) => (
        <mesh key={`cheek${s}`} material={m.skin} position={[0.025, 0.032, s * 0.045]} scale={[1.1, 0.7, 0.8]}>
          <sphereGeometry args={[0.036, 20, 14]} />
        </mesh>
      ))}
      {/* cabello: casquete hacia la coronilla y la nuca */}
      <mesh material={m.hair} position={[-0.004, 0, 0]} rotation-z={Math.PI / 2 + 0.58} scale={[1.09, 1.02, 0.98]}>
        <sphereGeometry args={[HEAD_R, 48, 32, 0, Math.PI * 2, 0, Math.PI / 2 + 0.08]} />
      </mesh>
      {female && (
        <>
          <mesh material={m.hair} position={[-0.095, -0.045, 0]} scale={[1, 0.42, 1.1]}>
            <sphereGeometry args={[0.115, 32, 20]} />
          </mesh>
          <mesh material={m.hair} position={[-0.125, -0.012, 0]} scale={[0.95, 0.9, 1]}>
            <sphereGeometry args={[0.046, 20, 14]} />
          </mesh>
        </>
      )}
      {/* orejas con cavidad interna */}
      {[-1, 1].map((s) => (
        <group key={s} position={[0.0, -0.008, s * HEAD_R * 0.92]}>
          <mesh material={m.skin} scale={[0.72, 1.05, 0.36]}>
            <sphereGeometry args={[0.022, 20, 14]} />
          </mesh>
          <mesh position={[0.002, 0.002, s * 0.005]} scale={[0.48, 0.72, 0.25]}>
            <sphereGeometry args={[0.016, 14, 10]} />
            <meshStandardMaterial color="#b98366" roughness={0.65} />
          </mesh>
        </group>
      ))}
      {/* cejas */}
      {eyes.map((z) => (
        <mesh key={z} material={m.hair} position={[-0.038, surf(-0.038, z, 0.001), z]} rotation={[Math.PI / 2, 0, z > 0 ? 0.14 : -0.14]}>
          <capsuleGeometry args={[female ? 0.0028 : 0.0038, 0.025, 4, 10]} />
        </mesh>
      ))}
      {/* ojos */}
      {eyes.map((z, i) => (
        <group key={z} position={[-0.01, surf(-0.01, z) - 0.014, z]}>
          {open ? (
            <group key="open">
              <mesh>
                <sphereGeometry args={[0.0145, 24, 16]} />
                <meshStandardMaterial color={sclera} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0.0147, 0]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[0.0088, 28]} />
                <meshStandardMaterial color="#4a3121" roughness={0.3} />
              </mesh>
              <mesh
                ref={(el) => {
                  pupils.current[i] = el;
                }}
                position={[0, 0.0149, 0]}
                rotation-x={-Math.PI / 2}
              >
                <circleGeometry args={[0.0046, 24]} />
                <meshBasicMaterial color="#050505" />
              </mesh>
              {/* brillo corneal */}
              <mesh position={[-0.0026, 0.015, 0.0026]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[0.0016, 10]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              {/* párpado superior e inferior */}
              <mesh material={m.skin} rotation-z={1.12} scale={1.06}>
                <sphereGeometry args={[0.0155, 20, 12, 0, Math.PI * 2, 0, 0.72]} />
              </mesh>
              <mesh material={m.skin} rotation-z={-2.05} scale={1.05}>
                <sphereGeometry args={[0.0152, 20, 10, 0, Math.PI * 2, 0, 0.55]} />
              </mesh>
              {looks.has("pale-mucosa") && (
                <mesh position={[0.013, 0.01, 0]} rotation-x={Math.PI / 2}>
                  <capsuleGeometry args={[0.0028, 0.016, 4, 8]} />
                  <meshStandardMaterial color="#ecd3cd" roughness={0.4} />
                </mesh>
              )}
            </group>
          ) : (
            <group key="closed">
              <mesh material={m.skin}>
                <sphereGeometry args={[0.0155, 20, 14]} />
              </mesh>
              <mesh material={m.dark} position={[0.005, 0.0136, 0]} rotation-x={Math.PI / 2}>
                <capsuleGeometry args={[0.0014, 0.019, 4, 8]} />
              </mesh>
            </group>
          )}
          {looks.has("sunken-eyes") && (
            <mesh position={[0, 0.012, 0]} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.013, 0.025, 32]} />
              <meshBasicMaterial color="#5d4550" transparent opacity={0.45} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      {/* linterna de exploración pupilar */}
      {/* linterna: llega desde la frente, apuntando al ojo que se explora */}
      <group ref={light} position={[-0.008, 0.0, 0.037]} visible={false}>
        <group position={[-0.06, 0.13, 0]} rotation-z={0.75}>
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.0045, 0.0045, 0.06, 14]} />
            <primitive object={steel} attach="material" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.005, 12, 10]} />
            <meshBasicMaterial color="#fffbe6" toneMapped={false} />
          </mesh>
        </group>
        <mesh position={[0, surf(-0.008, 0.037) + 0.005, 0]} rotation-x={-Math.PI / 2} renderOrder={6}>
          <circleGeometry args={[0.02, 28]} />
          <meshBasicMaterial color="#fff3b0" transparent opacity={0.12} depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <pointLight position={[-0.02, 0.06, 0]} intensity={0.25} distance={0.25} color="#fff4d6" />
      </group>
      {/* nariz: puente + punta */}
      <mesh material={m.skin} position={[0.022, surf(0.022, 0, 0.003), 0]} rotation-z={-1.32} scale={[0.85, 1, 0.72]}>
        <capsuleGeometry args={[0.0085, 0.028, 8, 14]} />
      </mesh>
      <mesh material={m.skin} position={[0.042, surf(0.042, 0, 0.006), 0]} scale={[1.05, 0.9, 0.95]}>
        <sphereGeometry args={[0.0115, 18, 14]} />
      </mesh>
      <group ref={nostrils} position={[0.051, surf(0.051, 0, 0.003), 0]}>
        {[-0.0065, 0.0065].map((z) => (
          <mesh key={z} material={m.dark} position={[0, 0, z]} scale={[1, 0.55, 0.8]}>
            <sphereGeometry args={[0.0035, 10, 8]} />
          </mesh>
        ))}
      </group>
      {/* boca: el grupo se inclina con la superficie de la cara */}
      <group position={[0.068, surf(0.068, 0) - 0.002, 0]} rotation-z={-0.75}>
        <group rotation-y={droop ? 0.32 : 0} position={[0, droop ? -0.001 : 0, 0]} scale={swollen ? [1.6, 1.9, 1.12] : 1}>
          <mesh material={m.lips} position={[-0.0035, 0.0015, 0]} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.0042, 0.022, 6, 12]} />
          </mesh>
          <mesh material={m.lips} position={[0.0048, 0.0012, 0]} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.0048, 0.019, 6, 12]} />
          </mesh>
          <mesh material={m.dark} position={[0.0005, 0.0032, 0]} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.0011, 0.026, 4, 8]} />
          </mesh>
        </group>
      </group>
      {edema &&
        [-1, 1].map((s) => (
          <mesh key={s} material={m.skin} position={[0.04, surf(0.04, 0.055) - 0.014, s * 0.056]}>
            <sphereGeometry args={[0.033, 20, 14]} />
          </mesh>
        ))}
      {looks.has("sweat") &&
        [
          [-0.055, -0.03],
          [-0.048, 0.022],
          [-0.062, 0.046],
          [-0.04, -0.055],
          [-0.066, 0.0],
          [0.03, 0.06],
          [0.025, -0.062]
        ].map(([dx, dz]) => (
          <mesh key={`${dx}${dz}`} material={m.sweat} position={[dx, surf(dx, dz, 0.0015), dz]} scale={[1, 0.55, 1]}>
            <sphereGeometry args={[0.0038, 10, 8]} />
          </mesh>
        ))}
    </group>
  );
}

/* ---------------------------------------------------------------- cuello */

function Neck({ m, looks, breath }: { m: Mats; looks: Set<Look>; breath: Breath }) {
  const cords = useRef<THREE.Group>(null);
  const vein = useRef<THREE.MeshStandardMaterial>(null);
  const jvd = looks.has("neck-jvd");
  useFrame(({ clock }) => {
    if (cords.current) cords.current.scale.setScalar(1 + breath.current * 0.35);
    if (vein.current) vein.current.emissiveIntensity = 0.15 + Math.max(0, Math.sin(clock.elapsedTime * 6)) * 0.4;
  });
  const veinGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.8, 0.886, 0.042), new THREE.Vector3(-0.735, 0.904, 0.047), new THREE.Vector3(-0.67, 0.893, 0.05)]);
    return new THREE.TubeGeometry(curve, 24, 0.0065, 8, false);
  }, []);
  return (
    <group>
      <mesh material={m.skin} position={[-0.73, 0.865, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.048, 0.053, 0.17, 28]} />
      </mesh>
      {/* tráquea: se desvía a la derecha (+Z) en el neumotórax a tensión */}
      <mesh material={m.skin} position={[-0.735, 0.906, jvd ? 0.024 : 0]} rotation-z={Math.PI / 2}>
        <capsuleGeometry args={[0.012, 0.07, 6, 12]} />
      </mesh>
      {jvd && (
        <mesh geometry={veinGeo}>
          <meshStandardMaterial ref={vein} color="#6f66a6" emissive="#4c1d95" emissiveIntensity={0.2} roughness={0.4} />
        </mesh>
      )}
      {looks.has("neck-accessory") && (
        <group ref={cords} position={[-0.735, 0.9, 0]}>
          {[-1, 1].map((s) => (
            <mesh key={s} material={m.skin} position={[0, 0, s * 0.03]} rotation={[0, s * 0.35, Math.PI / 2]}>
              <capsuleGeometry args={[0.0085, 0.11, 6, 12]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/* ----------------------------------------------------------------- brazos */

function Bumps({ seed, from, to, r, count, color, size = 0.011, spread = 1.2, opacity = 0.85, material }: { seed: number; from: number; to: number; r: number; count: number; color?: string; size?: number; spread?: number; opacity?: number; material?: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const rnd = rand(seed);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const x = from + rnd() * (to - from);
      const th = (rnd() * 2 - 1) * spread;
      o.position.set(x, Math.cos(th) * r, Math.sin(th) * r);
      o.rotation.set(th, 0, 0);
      const s = 0.6 + rnd() * 0.8;
      o.scale.set(s * 1.3, s * 0.35, s);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  }, [seed, from, to, r, count, spread]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} material={material}>
      <sphereGeometry args={[size, 10, 8]} />
      {!material && <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.6} depthWrite={false} />}
    </instancedMesh>
  );
}

function Arm({ side, m, looks, focus, hr }: { side: 1 | -1; m: Mats; looks: Set<Look>; focus: Look | null; hr: number }) {
  const g = useRef<THREE.Group>(null);
  const hand = useRef<THREE.Group>(null);
  const right = side === 1;
  const edema = looks.has("edema");
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (g.current) {
      let lift = 0;
      if (focus === "arm-weak") {
        // prueba de Barré: el brazo sano se mantiene, el parético cae
        const ph = (t % 4.5) / 4.5;
        const up = ph < 0.2 ? ease(ph / 0.2) : ph < 0.8 ? 1 : 1 - ease((ph - 0.8) / 0.2);
        if (right) {
          const fall = ph < 0.25 ? 1 : ph < 0.6 ? 1 - ease((ph - 0.25) / 0.35) : 0;
          lift = up * 0.9 * fall + (ph > 0.2 && ph < 0.6 ? Math.sin(t * 30) * 0.015 : 0);
        } else lift = up * 0.9;
      }
      g.current.rotation.z = THREE.MathUtils.lerp(g.current.rotation.z, lift, 0.14);
    }
    if (hand.current) {
      const tr = looks.has("tremor");
      hand.current.rotation.x = tr ? Math.sin(t * 55) * 0.07 : 0;
      hand.current.rotation.z = tr ? Math.sin(t * 43) * 0.04 : 0;
    }
  });
  return (
    <group ref={g} position={[SHOULDER[0], SHOULDER[1], SHOULDER[2] * side]}>
      {/* deltoides / manga conectada suavemente al tórax */}
      <mesh material={m.gown} position={[0.02, 0.01, -side * 0.035]} scale={[1.15, 0.9, 1.05]}>
        <sphereGeometry args={[0.06, 28, 20]} />
      </mesh>
      <mesh material={m.gown} position={[0.075, 0.004, -side * 0.015]} rotation={[0, side * 0.08, Math.PI / 2]} scale={[0.92, 1, 1.02]}>
        <capsuleGeometry args={[0.052, 0.09, 8, 24]} />
      </mesh>
      <mesh material={m.skin} position={[0.175, 0, 0]} rotation-z={Math.PI / 2}>
        <capsuleGeometry args={[0.039, 0.19, 8, 24]} />
      </mesh>
      <mesh material={m.skin} position={[0.42, -0.004, 0]} rotation-z={Math.PI / 2} scale={edema ? [1.2, 1, 1.2] : 1}>
        <capsuleGeometry args={[0.032, 0.22, 8, 24]} />
      </mesh>
      {/* muñeca continua sin hueco */}
      <mesh material={m.skin} position={[0.545, -0.006, 0]} rotation-z={Math.PI / 2} scale={edema ? [1.15, 1, 1.15] : [0.75, 1, 0.92]}>
        <capsuleGeometry args={[0.025, 0.05, 8, 16]} />
      </mesh>
      <group ref={hand} position={[0.565, -0.007, 0]} scale={edema ? 1.15 : 1}>
        <Hand m={m} side={side} />
        {right && focus === "cap-refill" && <CapRefill m={m} />}
      </group>
      {right && focus === "pulses" && <PulseCheck m={m} hr={hr} />}
      {looks.has("hives") && (
        <>
          <Bumps seed={side > 0 ? 3 : 7} from={0.05} to={0.27} r={0.039} count={16} color="#e0645f" />
          <Bumps seed={side > 0 ? 5 : 9} from={0.3} to={0.53} r={0.034} count={16} color="#e0645f" />
        </>
      )}
      {looks.has("sweat") && <Bumps seed={side > 0 ? 11 : 13} from={0.3} to={0.53} r={0.0355} count={10} size={0.0035} material={m.sweat} spread={1.0} />}
      {right && looks.has("puncture") && (
        <group position={[0.29, 0.037, 0]}>
          {[
            [0, 0],
            [0.012, 0.006],
            [-0.009, -0.004],
            [0.02, -0.003]
          ].map(([x, z]) => (
            <mesh key={`${x}${z}`} position={[x, 0.001, z]}>
              <sphereGeometry args={[0.0028, 8, 6]} />
              <meshStandardMaterial color="#6b1010" />
            </mesh>
          ))}
          <mesh scale={[1.5, 0.22, 1]}>
            <sphereGeometry args={[0.018, 16, 10]} />
            <meshStandardMaterial color="#6b5a8a" transparent opacity={0.45} depthWrite={false} />
          </mesh>
        </group>
      )}
      {right && looks.has("iv-redness") && (
        <mesh position={[0.4, 0.028, 0]} scale={[1.7, 0.25, 1.3]}>
          <sphereGeometry args={[0.022, 20, 12]} />
          <meshStandardMaterial color="#e2524d" emissive="#b91c1c" emissiveIntensity={0.35} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function Hand({ m, side }: { m: Mats; side: 1 | -1 }) {
  const fingers: { z: number; x: number; len: number; r: number; splay: number }[] = [
    { z: -0.017, x: 0.052, len: 0.036, r: 0.0066, splay: -0.06 },
    { z: -0.0055, x: 0.056, len: 0.042, r: 0.0068, splay: -0.015 },
    { z: 0.006, x: 0.054, len: 0.038, r: 0.0066, splay: 0.02 },
    { z: 0.017, x: 0.048, len: 0.029, r: 0.0058, splay: 0.07 }
  ];
  return (
    <group>
      {/* palma más estilizada y conectada a la muñeca */}
      <mesh material={m.hand} position={[0.024, 0, 0]} scale={[1.15, 0.44, 0.78]}>
        <sphereGeometry args={[0.034, 24, 16]} />
      </mesh>
      {fingers.map((f) => (
        <mesh
          key={f.z}
          material={m.hand}
          position={[f.x, -0.004, f.z * side]}
          rotation={[0, f.splay * side, Math.PI / 2 - 0.16]}
        >
          <capsuleGeometry args={[f.r, f.len, 6, 12]} />
        </mesh>
      ))}
      {/* pulgar relajado junto a la palma */}
      <mesh
        material={m.hand}
        position={[0.024, -0.003, -side * 0.026]}
        rotation={[0, -side * 0.4, Math.PI / 2 - 0.14]}
      >
        <capsuleGeometry args={[0.0074, 0.026, 6, 12]} />
      </mesh>
    </group>
  );
}

/** Llenado capilar: se presiona la uña y se ve cuánto tarda en recuperar el color */
function CapRefill({ m }: { m: Mats }) {
  const press = useRef<THREE.Mesh>(null);
  const blanch = useRef<THREE.MeshBasicMaterial>(null);
  const refill = 4;
  useFrame(({ clock }) => {
    const T = 1.6 + refill + 1;
    const t = clock.elapsedTime % T;
    const down = t < 1.6 ? Math.min(1, t / 0.3) * (t > 1.3 ? (1.6 - t) / 0.3 : 1) : 0;
    if (press.current) press.current.position.y = 0.036 - down * 0.02;
    if (blanch.current) blanch.current.opacity = t < 1.6 ? Math.min(1, t / 0.3) * 0.95 : Math.max(0, 0.95 * (1 - (t - 1.6) / refill));
  });
  return (
    <group position={[0.08, -0.006, -0.0055]}>
      <mesh position={[0, 0.0088, 0]} rotation-x={-Math.PI / 2} renderOrder={5}>
        <circleGeometry args={[0.0072, 20]} />
        <meshBasicMaterial ref={blanch} color="#fff6f0" transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={press} material={m.glove} position={[0, 0.036, 0]} scale={[1, 0.8, 1]}>
        <sphereGeometry args={[0.011, 16, 12]} />
      </mesh>
    </group>
  );
}

/** Dos dedos sobre el pulso radial y una onda en cada latido */
function PulseCheck({ m, hr }: { m: Mats; hr: number }) {
  const ring = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const ph = (clock.elapsedTime * hr) / 60 % 1;
    if (ring.current) ring.current.scale.setScalar(0.5 + ph * 1.6);
    if (mat.current) mat.current.opacity = 0.8 * (1 - ph);
  });
  return (
    <group position={[0.54, 0.03, 0.012]}>
      {[-0.012, 0.012].map((x) => (
        <mesh key={x} material={m.glove} position={[x, 0.012, 0]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.009, 0.03, 4, 10]} />
        </mesh>
      ))}
      <mesh ref={ring} position={[0, 0.004, 0]} rotation-x={-Math.PI / 2} renderOrder={6}>
        <ringGeometry args={[0.018, 0.022, 32]} />
        <meshBasicMaterial ref={mat} color="#f43f5e" transparent depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
}

/* ---------------------------------------------------------------- piernas */

function Leg({ side, m, looks, focus }: { side: 1 | -1; m: Mats; looks: Set<Look>; focus: Look | null }) {
  const shin = useRef<THREE.Group>(null);
  const hammer = useRef<THREE.Group>(null);
  const right = side === 1;
  const edema = looks.has("edema");
  const reflex = right && focus === "hyperreflexia";
  useFrame(({ clock }) => {
    if (!shin.current) return;
    let kick = 0;
    if (reflex) {
      const t = clock.elapsedTime % 1.8;
      if (hammer.current) hammer.current.position.y = t < 0.15 ? 0.16 - (t / 0.15) * 0.085 : 0.075 + Math.min(1, (t - 0.15) / 0.5) * 0.085;
      kick = t > 0.17 && t < 0.75 ? Math.sin(((t - 0.17) / 0.58) * Math.PI) * 0.4 : 0;
    }
    shin.current.rotation.z = kick;
  });
  return (
    <group position={[HIP[0], HIP[1], HIP[2] * side]}>
      <mesh material={m.skin} position={[0.15, 0, 0]} rotation-z={Math.PI / 2}>
        <capsuleGeometry args={[0.064, 0.19, 8, 24]} />
      </mesh>
      <group ref={shin} position={[0.3, -0.006, 0]}>
        <mesh material={m.skin} position={[0.18, -0.006, 0]} rotation-z={Math.PI / 2} scale={edema ? [1.28, 1, 1.28] : 1}>
          <capsuleGeometry args={[0.045, 0.28, 8, 24]} />
        </mesh>
        {/* rodilla suave */}
        <mesh material={m.skin} position={[0.0, 0.006, 0]} scale={[1.1, 0.78, 0.96]}>
          <sphereGeometry args={[0.05, 24, 16]} />
        </mesh>
        <group position={[0.39, -0.008, 0]} scale={edema ? 1.18 : 1}>
          <mesh material={m.skin} position={[-0.01, 0, 0]} scale={[1, 0.9, 0.9]}>
            <sphereGeometry args={[0.038, 20, 14]} />
          </mesh>
          <mesh material={m.skin} position={[0.016, 0.046, 0]} rotation-z={-0.18} scale={[0.68, 1, 1.05]}>
            <capsuleGeometry args={[0.032, 0.07, 8, 16]} />
          </mesh>
        </group>
        {looks.has("hives") && <Bumps seed={side > 0 ? 21 : 23} from={0.04} to={0.34} r={0.046} count={14} color="#e0645f" />}
        {looks.has("mottled") && <Bumps seed={side > 0 ? 31 : 37} from={-0.05} to={0.08} r={0.052} count={16} size={0.02} spread={1.1} color="#8a5a90" opacity={0.55} />}
      </group>
      {looks.has("hives") && <Bumps seed={side > 0 ? 41 : 43} from={0.04} to={0.27} r={0.065} count={14} color="#e0645f" />}
      {looks.has("mottled") && <Bumps seed={side > 0 ? 51 : 53} from={0.2} to={0.3} r={0.064} count={10} size={0.02} spread={1.1} color="#8a5a90" opacity={0.5} />}
      {reflex && (
        <group ref={hammer} position={[0.3, 0.16, 0.0]}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.013, 0.013, 0.05, 20]} />
            <meshStandardMaterial color="#e11d48" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.06, 0.04]} rotation-x={-0.6}>
            <cylinderGeometry args={[0.004, 0.004, 0.15, 10]} />
            <primitive object={steel} attach="material" />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* ---------------------------------------------------------------- frazada */

/** Frazada que cae sobre las piernas; se dobla a los pies al examinar extremidades */
function Blanket({ uncovered }: { uncovered: boolean }) {
  const g = useRef<THREE.Group>(null);
  const roll = useRef<THREE.Mesh>(null);
  const START = 0.34;
  const END = 1.02;
  const geo = useMemo(() => {
    const L = END - START;
    const W = 1.0;
    const geo = new THREE.PlaneGeometry(L, W, 70, 50);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i) - L / 2; // local: [-L, 0], el origen está en los pies
      const gx = END + lx;
      let z = p.getZ(i);
      const top = gx < 0.48 ? 0.145 : gx < 0.84 ? 0.145 - ((gx - 0.48) / 0.36) * 0.04 : 0.105 + clamp01((gx - 0.84) / 0.05) * 0.085;
      let h = 0;
      for (const lz of [-HIP[2], HIP[2]]) {
        const d = Math.abs(z - lz) / 0.135;
        if (d < 1) h = Math.max(h, top * Math.pow(Math.cos((d * Math.PI) / 2), 0.7));
      }
      let y = Math.max(h, 0.014);
      const over = Math.abs(z) - 0.4;
      if (over > 0) {
        y = 0.014 - over * 1.2;
        z = Math.sign(z) * (0.405 + over * 0.12);
      } else if (over > -0.04) y = Math.min(y, 0.014 + (-over / 0.04) * (y - 0.014));
      p.setXYZ(i, lx, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);
  useFrame((_, dt) => {
    if (!g.current) return;
    const s = THREE.MathUtils.damp(g.current.scale.x, uncovered ? 0.06 : 1, 4, dt);
    g.current.scale.x = s;
    g.current.scale.y = 0.6 + 0.4 * s;
    if (roll.current) {
      const k = clamp01((1 - s) / 0.94);
      roll.current.scale.set(k, k, 1);
      roll.current.visible = k > 0.02;
    }
  });
  const tex = useMemo(() => blanketTexture(), []);
  return (
    <group position={[END, MY, 0]}>
      <group ref={g}>
        <mesh geometry={geo}>
          <meshStandardMaterial map={tex} roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <mesh ref={roll} position={[-0.06, 0.06, 0]} rotation-x={Math.PI / 2} visible={false}>
        <capsuleGeometry args={[0.055, 0.68, 8, 24]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------- hologramas y maniobras */

const holo = (color: string, opacity = 0.4) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });

/** Efectos que acompañan al signo enfocado: estetoscopio, pulmones, corazón, palpación… */
export function SignFx({ looks, focus, focusSpot, vitals, uncovered }: { looks: Set<Look>; focus: Look | null; focusSpot: V3 | null; vitals: Vitals; uncovered: boolean }) {
  const chest = focus?.startsWith("lungs") || focus?.startsWith("heart");
  return (
    <group>
      {chest && focusSpot && <Stethoscope at={focusSpot} look={focus!} rr={vitals.rr} hr={vitals.hr} />}
      {focus?.startsWith("lungs") && <Lungs look={focus} rr={vitals.rr} />}
      {focus?.startsWith("heart") && <Heart irregular={focus === "heart-irregular"} hr={vitals.hr} />}
      {(focus === "abd-palpate" || focus === "abd-rebound") && <Palpation rebound={focus === "abd-rebound"} at={focus === "abd-rebound" ? SPOTS.fossaR : SPOTS.abdomen} />}
      {(focus === "uterus-term" || focus === "uterus-boggy") && <Uterus boggy={focus === "uterus-boggy"} />}
      {looks.has("bleeding") && <BloodPool big={uncovered} />}
      {focus === "lumbar" && <Kidneys />}
      {looks.has("dark-urine") && <UrineBag />}
    </group>
  );
}

function Stethoscope({ at, look, rr, hr }: { at: V3; look: Look; rr: number; hr: number }) {
  const rings = useRef<THREE.Group>(null);
  const heart = look.startsWith("heart");
  const silent = look === "lungs-silentL";
  const color = look === "lungs-wheeze" ? "#facc15" : look === "lungs-crackles" ? "#fb923c" : heart ? "#f43f5e" : "#38bdf8";
  const tube = useMemo(() => {
    const s = new THREE.Vector3(at[0], at[1] + 0.012, at[2]);
    const curve = new THREE.CatmullRomCurve3([s, new THREE.Vector3(s.x + 0.05, s.y + 0.12, s.z + 0.1), new THREE.Vector3(s.x + 0.2, s.y + 0.35, s.z + 0.35), new THREE.Vector3(s.x + 0.3, s.y + 0.9, s.z + 0.6)]);
    return new THREE.TubeGeometry(curve, 40, 0.005, 8, false);
  }, [at]);
  useFrame(({ clock }) => {
    if (!rings.current) return;
    const f = heart ? hr / 60 : Math.max(0.3, rr / 60);
    rings.current.children.forEach((r, i) => {
      const ph = (clock.elapsedTime * f + i / 3) % 1;
      r.scale.setScalar(0.6 + ph * 2.4);
      ((r as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = silent ? 0 : 0.7 * (1 - ph);
    });
  });
  return (
    <group>
      <group position={[at[0], at[1] + 0.008, at[2]]}>
        <mesh>
          <cylinderGeometry args={[0.022, 0.022, 0.01, 28]} />
          <primitive object={steel} attach="material" />
        </mesh>
        <mesh position={[0, -0.0055, 0]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.019, 28]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.2} />
        </mesh>
        <group ref={rings}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation-x={-Math.PI / 2} renderOrder={11}>
              <ringGeometry args={[0.03, 0.034, 40]} />
              <meshBasicMaterial color={color} transparent depthTest={false} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh geometry={tube}>
        <meshStandardMaterial color="#1f2937" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Lungs({ look, rr }: { look: Look; rr: number }) {
  const L = useRef<THREE.Group>(null);
  const R = useRef<THREE.Group>(null);
  const tree = useRef<THREE.Group>(null);
  const spots = useRef<THREE.Group>(null);
  const mats = useMemo(() => ({ lung: holo("#38bdf8", 0.28), lungBad: holo("#64748b", 0.25), air: holo("#f87171", 0.12), airway: holo("#a5f3fc", 0.55), wheeze: holo("#facc15", 0.7), crackle: holo("#fb923c", 0.9) }), []);
  const silentL = look === "lungs-silentL";
  const amp = look === "lungs-kussmaul" ? 0.22 : look === "lungs-shallow" ? 0.04 : 0.1;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const b = Math.max(0, Math.sin(t * Math.PI * 2 * Math.max(0.15, rr / 60)));
    const s = 1 + b * amp;
    if (R.current) R.current.scale.setScalar(s);
    if (L.current) L.current.scale.setScalar(silentL ? 0.42 : s);
    if (tree.current && look === "lungs-wheeze") tree.current.scale.set(1, 1, 0.7 + Math.abs(Math.sin(t * 14)) * 0.3);
    if (spots.current) spots.current.children.forEach((c, i) => (c.visible = Math.sin(t * 9 + i * 2.1) > 0.1 && b < 0.9));
  });
  const lung = (side: 1 | -1) => (
    <mesh scale={[1.45, 0.55, 0.78]} material={side === -1 && silentL ? mats.lungBad : mats.lung} renderOrder={9}>
      <sphereGeometry args={[0.1, 32, 20]} />
    </mesh>
  );
  return (
    <group>
      <group ref={R} position={[-0.47, 0.875, 0.088]}>
        {lung(1)}
      </group>
      <group ref={L} position={[-0.47, 0.875, silentL ? -0.05 : -0.088]}>
        {lung(-1)}
      </group>
      {silentL && (
        <mesh position={[-0.47, 0.875, -0.088]} scale={[1.45, 0.55, 0.78]} material={mats.air} renderOrder={8}>
          <sphereGeometry args={[0.1, 24, 16]} />
        </mesh>
      )}
      <group ref={tree} position={[-0.6, 0.89, 0]}>
        <mesh rotation-z={Math.PI / 2} position={[-0.07, 0, 0]} material={look === "lungs-wheeze" ? mats.wheeze : mats.airway} renderOrder={10}>
          <cylinderGeometry args={[0.009, 0.009, 0.14, 12]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0.04, 0, s * 0.03]} rotation={[0, s * -0.7, Math.PI / 2]} material={look === "lungs-wheeze" ? mats.wheeze : mats.airway} renderOrder={10}>
            <cylinderGeometry args={[0.006, 0.007, 0.1, 10]} />
          </mesh>
        ))}
      </group>
      {look === "lungs-crackles" && (
        <group ref={spots}>
          {[
            [-0.35, 0.1],
            [-0.37, 0.07],
            [-0.34, 0.12],
            [-0.39, 0.105],
            [-0.36, 0.085]
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, 0.885, z]} material={mats.crackle} renderOrder={11}>
              <sphereGeometry args={[0.009, 10, 8]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

function Heart({ irregular, hr }: { irregular: boolean; hr: number }) {
  const g = useRef<THREE.Group>(null);
  const next = useRef(0);
  const last = useRef(-10);
  const mat = useMemo(() => holo("#f43f5e", 0.6), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t >= next.current) {
      last.current = t;
      const base = 60 / Math.max(30, hr);
      next.current = t + (irregular ? base * (0.55 + Math.random() * 0.95) : base);
    }
    if (g.current) g.current.scale.setScalar(1 + 0.2 * Math.exp(-(t - last.current) * 12));
  });
  return (
    <group ref={g} position={[SPOTS.heart[0], 0.88, SPOTS.heart[2]]} rotation={[0, 0.5, 0]}>
      {[-0.016, 0.016].map((z) => (
        <mesh key={z} position={[-0.012, 0, z]} material={mat} renderOrder={10}>
          <sphereGeometry args={[0.03, 24, 16]} />
        </mesh>
      ))}
      <mesh position={[0.035, 0, 0]} rotation-z={-Math.PI / 2} material={mat} renderOrder={10}>
        <coneGeometry args={[0.04, 0.07, 24]} />
      </mesh>
    </group>
  );
}

function GloveHand({ m }: { m: THREE.Material }) {
  return (
    <group>
      <mesh material={m} scale={[1.3, 0.45, 1.05]}>
        <sphereGeometry args={[0.045, 20, 14]} />
      </mesh>
      {[-0.025, -0.008, 0.008, 0.025].map((z) => (
        <mesh key={z} material={m} position={[0.07, -0.006, z]} rotation-z={Math.PI / 2 - 0.25}>
          <capsuleGeometry args={[0.009, 0.04, 4, 10]} />
        </mesh>
      ))}
    </group>
  );
}

function Palpation({ rebound, at }: { rebound: boolean; at: V3 }) {
  const hand = useRef<THREE.Group>(null);
  const pain = useRef<THREE.Mesh>(null);
  const painMat = useRef<THREE.MeshBasicMaterial>(null);
  const glove = useMemo(() => new THREE.MeshStandardMaterial({ color: "#7c6ee6", roughness: 0.45 }), []);
  useFrame(({ clock }) => {
    const T = 2.2;
    const t = clock.elapsedTime % T;
    let depth: number;
    let flash = 0;
    if (rebound) {
      depth = t < 1.2 ? ease(t / 1.2) : t < 1.3 ? 1 - (t - 1.2) / 0.1 : 0;
      flash = t > 1.25 ? Math.max(0, 1 - (t - 1.25) / 0.8) : 0;
    } else {
      depth = Math.sin((t / T) * Math.PI);
      flash = depth * 0.6;
    }
    if (hand.current) hand.current.position.y = at[1] + 0.05 - depth * 0.03;
    if (pain.current) pain.current.scale.setScalar(0.6 + (rebound ? (1 - flash) * 1.8 : depth * 0.5));
    if (painMat.current) painMat.current.opacity = flash * 0.8;
  });
  return (
    <group>
      <group ref={hand} position={[at[0] - 0.02, at[1] + 0.05, at[2] + 0.02]} rotation-y={0.3}>
        <GloveHand m={glove} />
      </group>
      <mesh ref={pain} position={[at[0], at[1] + 0.01, at[2]]} rotation-x={-Math.PI / 2} renderOrder={11}>
        <ringGeometry args={[0.03, 0.05, 40]} />
        <meshBasicMaterial ref={painMat} color="#ef4444" transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Uterus({ boggy }: { boggy: boolean }) {
  const g = useRef<THREE.Group>(null);
  const mats = useMemo(() => ({ uterus: holo("#f472b6", 0.32), fetus: holo("#fda4af", 0.5), liver: holo("#f97316", 0.3), pain: holo("#ef4444", 0.6), navel: holo("#e2e8f0", 0.8) }), []);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const t = clock.elapsedTime;
    if (boggy) g.current.scale.set(1 + Math.sin(t * 5) * 0.05, 1 - Math.sin(t * 5) * 0.04, 1 + Math.cos(t * 4) * 0.04);
  });
  return (
    <group>
      {boggy ? (
        <group ref={g} position={[-0.11, 0.88, 0]}>
          <mesh scale={[1.25, 0.65, 1]} material={mats.uterus} renderOrder={9}>
            <sphereGeometry args={[0.11, 32, 20]} />
          </mesh>
        </group>
      ) : (
        <group position={[0.0, 0.9, 0]}>
          <mesh scale={[1.15, 0.72, 0.92]} material={mats.uterus} renderOrder={9}>
            <sphereGeometry args={[0.17, 32, 20]} />
          </mesh>
          <mesh position={[0.07, -0.01, 0.01]} material={mats.fetus} renderOrder={10}>
            <sphereGeometry args={[0.045, 20, 14]} />
          </mesh>
          <mesh position={[-0.04, 0.0, -0.01]} scale={[1.4, 0.8, 0.9]} material={mats.fetus} renderOrder={10}>
            <sphereGeometry args={[0.055, 20, 14]} />
          </mesh>
          {/* hígado y dolor en hipocondrio derecho */}
          <mesh position={[-0.27, 0.0, 0.08]} scale={[0.8, 0.45, 1.3]} material={mats.liver} renderOrder={9}>
            <sphereGeometry args={[0.08, 24, 16]} />
          </mesh>
          <mesh position={[-0.27, 0.07, 0.08]} rotation-x={-Math.PI / 2} material={mats.pain} renderOrder={11}>
            <ringGeometry args={[0.025, 0.04, 32]} />
          </mesh>
        </group>
      )}
      {/* ombligo como referencia de la altura uterina */}
      <mesh position={[-0.02, boggy ? 0.93 : 1.05, 0]} rotation-x={-Math.PI / 2} material={mats.navel} renderOrder={12}>
        <ringGeometry args={[0.006, 0.01, 20]} />
      </mesh>
    </group>
  );
}

function BloodPool({ big }: { big: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    if (!g.current) return;
    const target = (big ? 1 : 0.75) * (1 + Math.sin(clock.elapsedTime * 0.5) * 0.02);
    g.current.scale.setScalar(THREE.MathUtils.damp(g.current.scale.x, target, 1.5, dt));
  });
  return (
    <group ref={g} position={[SPOTS.perineum[0], MY + 0.003, 0]} scale={0.2}>
      {[
        [0, 0, 0.13],
        [0.08, 0.05, 0.08],
        [0.06, -0.07, 0.07],
        [0.14, 0.0, 0.06]
      ].map(([x, z, r], i) => (
        <mesh key={i} position={[x, i * 0.0004, z]} rotation-x={-Math.PI / 2} userData={{ noShadow: true }}>
          <circleGeometry args={[r, 40]} />
          <meshPhysicalMaterial color="#7f1010" roughness={0.15} clearcoat={1} />
        </mesh>
      ))}
    </group>
  );
}

function Kidneys() {
  const fist = useRef<THREE.Group>(null);
  const flash = useRef<THREE.MeshBasicMaterial>(null);
  const mats = useMemo(() => ({ kidney: holo("#fb7185", 0.4) }), []);
  const glove = useMemo(() => new THREE.MeshStandardMaterial({ color: "#7c6ee6", roughness: 0.45 }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime % 1.3;
    if (fist.current) fist.current.position.z = SPOTS.flank[2] + 0.1 - (t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.4)) * 0.07;
    if (flash.current) flash.current.opacity = t > 0.13 ? Math.max(0, 0.8 - (t - 0.13) * 1.6) : 0;
  });
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[SPOTS.flank[0], 0.8, s * 0.11]} scale={[1.4, 0.7, 0.8]} material={mats.kidney} renderOrder={9}>
          <sphereGeometry args={[0.04, 20, 14]} />
        </mesh>
      ))}
      <mesh position={[SPOTS.flank[0], 0.81, 0.15]} renderOrder={11}>
        <sphereGeometry args={[0.06, 20, 14]} />
        <meshBasicMaterial ref={flash} color="#ef4444" transparent opacity={0} depthTest={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <group ref={fist} position={[SPOTS.flank[0], SPOTS.flank[1], SPOTS.flank[2] + 0.1]}>
        <mesh material={glove} scale={[1.2, 0.9, 1]}>
          <sphereGeometry args={[0.035, 20, 14]} />
        </mesh>
      </group>
    </group>
  );
}

function UrineBag() {
  const tube = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.3, MY + 0.02, 0.36), new THREE.Vector3(0.45, MY - 0.02, 0.46), new THREE.Vector3(0.55, 0.58, 0.48), new THREE.Vector3(SPOTS.urineBag[0], SPOTS.urineBag[1] + 0.11, SPOTS.urineBag[2])]);
    return new THREE.TubeGeometry(curve, 32, 0.004, 6, false);
  }, []);
  return (
    <group>
      <group position={SPOTS.urineBag}>
        <mesh>
          <boxGeometry args={[0.17, 0.2, 0.025]} />
          <primitive object={clearPlastic} attach="material" />
        </mesh>
        <mesh position={[0, -0.035, 0]}>
          <boxGeometry args={[0.15, 0.12, 0.02]} />
          <meshStandardMaterial color="#5a2a10" roughness={0.2} transparent opacity={0.9} />
        </mesh>
        <mesh position={[0, 0.12, -0.01]}>
          <boxGeometry args={[0.12, 0.02, 0.01]} />
          <primitive object={steel} attach="material" />
        </mesh>
      </group>
      <mesh geometry={tube}>
        <meshStandardMaterial color="#d6b98c" transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

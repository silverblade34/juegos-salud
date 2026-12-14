import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Html, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { modelUrl, type V3, type View } from "./bones";

/**
 * Visor de huesos reales (BodyParts3D). Coloca el hueso en posición anatómica,
 * permite girarlo libremente y devuelve el punto tocado en coordenadas del modelo (mm).
 */

export type MarkerTone = "target" | "ok" | "bad" | "info";
export interface Marker {
  id: string;
  pos: V3;
  tone: MarkerTone;
  label?: string;
}

export interface BoneViewerProps {
  file: string;
  /** Lado izquierdo: el modelo (derecho) se refleja */
  mirror?: boolean;
  view: View;
  /** Cambia para volver a encuadrar la cámara en `view` */
  viewKey?: string | number;
  /** Mallas resaltadas (cráneo) */
  highlight?: string[];
  /** Atenúa el resto cuando hay resaltado */
  dimOthers?: boolean;
  markers?: Marker[];
  onTap?: (pos: V3, mesh: string) => void;
  onMarker?: (id: string) => void;
  autoRotate?: boolean;
  interactive?: boolean;
  preserveDrawingBuffer?: boolean;
  /** Encuadrar el lado izquierdo del paciente (huesos «-l» del cráneo) */
  viewLeft?: boolean;
  /** Multiplica la distancia de la cámara (>1 = más lejos) */
  distance?: number;
}

const BONE = new THREE.MeshPhysicalMaterial({ color: "#e8dcc4", roughness: 0.62, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6, sheen: 0.25, sheenColor: new THREE.Color("#fff3dd"), sheenRoughness: 0.8 });
const HIGHLIGHT = "#f59e0b";
const GHOST = new THREE.MeshBasicMaterial({ color: "#f59e0b", transparent: true, opacity: 0.32, depthTest: false, depthWrite: false });
const TONES: Record<MarkerTone, string> = { target: "#f59e0b", ok: "#22c55e", bad: "#ef4444", info: "#38bdf8" };

/** Rotación BodyParts3D (Z arriba, -Y anterior) a three (Y arriba, +Z anterior) */
const BP_TO_THREE = new THREE.Euler(-Math.PI / 2, 0, 0);
const FIT = 2.2;

const VIEW_DIR: Record<View, V3> = {
  ant: [0, 0.12, 1],
  post: [0, 0.12, -1],
  lat: [-1, 0.12, 0.08],
  med: [1, 0.12, 0.08],
  sup: [0, 1, 0.35],
  inf: [0, -1, 0.35]
};

function useBoneModel(file: string) {
  const gltf = useGLTF(modelUrl(file));
  return useMemo(() => {
    const scene = gltf.scene.clone(true);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
        m.material = BONE.clone();
        m.castShadow = true;
        meshes.push(m);
      }
    });
    // encuadre: centro y escala en el espacio ya rotado a posición anatómica
    const holder = new THREE.Group();
    holder.rotation.copy(BP_TO_THREE);
    holder.add(scene);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    holder.remove(scene);
    const scale = FIT / Math.max(size.x, size.y, size.z);
    return { scene, meshes, scale, center, size };
  }, [gltf]);
}

function CameraRig({ view, viewKey, mirror, radius }: { view: View; viewKey?: string | number; mirror?: boolean; radius: number }) {
  // mirror aquí significa «mirar el lado izquierdo del paciente»
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void; addEventListener: (e: string, f: () => void) => void; removeEventListener: (e: string, f: () => void) => void } | null;
  const goal = useRef<THREE.Vector3 | null>(null);
  useEffect(() => {
    const [x, y, z] = VIEW_DIR[view];
    goal.current = new THREE.Vector3(mirror ? -x : x, y, z).normalize().multiplyScalar(radius);
  }, [view, viewKey, mirror, radius]);
  useEffect(() => {
    if (!controls) return;
    const stop = () => (goal.current = null);
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);
  useFrame((_, dt) => {
    if (!goal.current) return;
    // giro sobre la esfera (slerp): funciona aunque la cámara esté en el lado opuesto del hueso
    const k = 1 - Math.exp(-dt * 6);
    const cur = camera.position.clone();
    const r = THREE.MathUtils.lerp(cur.length(), goal.current.length(), k);
    const a = cur.normalize();
    const b = goal.current.clone().normalize();
    const angle = a.angleTo(b);
    if (angle > 1e-4) {
      let axis = new THREE.Vector3().crossVectors(a, b);
      // opuestos exactos: girar alrededor del eje vertical
      if (axis.lengthSq() < 1e-8) axis = Math.abs(a.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      a.applyAxisAngle(axis.normalize(), Math.min(angle, Math.max(angle * k, 0.01)));
    }
    camera.position.copy(a.multiplyScalar(r));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
    }
    if (angle < 0.003 && Math.abs(r - goal.current.length()) < 0.01) goal.current = null;
  });
  return null;
}

/** Luz que acompaña a la cámara: el hueso se ve bien desde cualquier ángulo (también desde abajo) */
function Headlight() {
  const ref = useRef<THREE.DirectionalLight>(null);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    // un poco arriba y a la derecha de la cámara para conservar relieve
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    ref.current.position.copy(camera.position).addScaledVector(right, 1.2).addScaledVector(up, 1.5);
  });
  return <directionalLight ref={ref} intensity={1.1} color="#fff8ee" />;
}

function Pin({ m, hidden, onMarker }: { m: Marker; hidden: boolean; onMarker?: (id: string) => void }) {
  const color = TONES[m.tone];
  const op = hidden ? 0.18 : 1;
  return (
    <group position={m.pos}>
      <mesh renderOrder={10}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshBasicMaterial color={color} depthTest={false} transparent opacity={0.95 * op} />
      </mesh>
      <mesh renderOrder={9}>
        <sphereGeometry args={[2.2, 20, 14]} />
        <meshBasicMaterial color={color} depthTest={false} transparent opacity={0.28 * op} />
      </mesh>
      {m.label && (
        <Html center zIndexRange={[20, 0]} style={{ pointerEvents: onMarker && !hidden ? "auto" : "none", opacity: hidden ? 0.22 : 1, transition: "opacity 0.2s" }}>
          <button type="button" className={`bone-pin bone-pin--${m.tone}`} onClick={() => onMarker?.(m.id)}>
            {m.label}
          </button>
        </Html>
      )}
    </group>
  );
}

/** Marca como ocultos los marcadores que quedan detrás del hueso (raycast cada 200 ms, no en cada cuadro) */
function useOcclusion(markers: Marker[] | undefined, meshes: THREE.Mesh[], root: React.RefObject<THREE.Group | null>) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const acc = useRef(0);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  useFrame(({ camera }, dt) => {
    acc.current += dt;
    if (acc.current < 0.2 || !markers?.length || !root.current) return;
    acc.current = 0;
    const next: Record<string, boolean> = {};
    let changed = false;
    for (const m of markers) {
      const wp = root.current.localToWorld(new THREE.Vector3(...m.pos));
      const dir = wp.clone().sub(camera.position);
      const d = dir.length();
      ray.set(camera.position, dir.normalize());
      ray.far = d;
      const hit = ray.intersectObjects(meshes, false)[0];
      // tolerancia: el punto está sobre la superficie; solo cuenta lo que esté claramente delante
      next[m.id] = !!hit && hit.distance < d - 0.04;
      if (next[m.id] !== !!hidden[m.id]) changed = true;
    }
    if (changed) setHidden(next);
  });
  return hidden;
}

export function BoneModel({ file, mirror, highlight, dimOthers, markers, onTap, onMarker }: BoneViewerProps) {
  const { scene, meshes, scale, center } = useBoneModel(file);
  const inner = useRef<THREE.Group>(null);
  const hidden = useOcclusion(markers, meshes, inner);

  useLayoutEffect(() => {
    const hl = new Set(highlight ?? []);
    for (const m of meshes) {
      const mat = m.material as THREE.MeshPhysicalMaterial;
      const on = hl.has(m.name);
      const dim = dimOthers && hl.size > 0 && !on;
      mat.color.set(on ? "#f6c46a" : dim ? "#7d8592" : "#e8dcc4");
      mat.emissive.set(on ? HIGHLIGHT : "#000000");
      mat.emissiveIntensity = on ? 0.28 : 0;
      mat.roughness = dim ? 0.8 : 0.62;
      // capa «rayos X»: el hueso resaltado se ve aunque lo tapen otros (etmoides, vómer, palatino...)
      const ghost = m.children.find((c) => c.userData.ghost) as THREE.Mesh | undefined;
      if (on && !ghost) {
        const g = new THREE.Mesh(m.geometry, GHOST);
        g.userData.ghost = true;
        g.renderOrder = 5;
        g.raycast = () => {};
        m.add(g);
      } else if (!on && ghost) m.remove(ghost);
    }
  }, [meshes, highlight, dimOthers]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!onTap || e.delta > 6) return;
    e.stopPropagation();
    const local = scene.worldToLocal(e.point.clone());
    onTap([local.x, local.y, local.z], e.object.name);
  };

  // marcadores de tamaño constante en pantalla, sin importar el tamaño real del hueso
  const pinScale = 0.03 / scale;

  return (
    <group scale={[mirror ? -scale : scale, scale, scale]}>
      <group position={[-center.x, -center.y, -center.z]}>
        <group ref={inner} rotation={BP_TO_THREE}>
          <primitive object={scene} onClick={handleClick} />
          {markers?.map((m) => (
            <group key={m.id} position={m.pos} scale={pinScale}>
              <Pin m={{ ...m, pos: [0, 0, 0] }} hidden={!!hidden[m.id]} onMarker={onMarker} />
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

export function BoneViewer(props: BoneViewerProps) {
  const radius = 4.6 * (props.distance ?? 1);
  return (
    <Canvas
      camera={{ position: [0, 0.4, radius], fov: 38, near: 0.05, far: 100 }}
      dpr={[1, 2]}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0, preserveDrawingBuffer: props.preserveDrawingBuffer }}
    >
      <hemisphereLight args={["#fff6e8", "#1b2436", 0.55]} />
      <directionalLight position={[3, 5, 4]} intensity={0.9} />
      <directionalLight position={[-4, 1, -3]} intensity={0.4} color="#cfe0ff" />
      <Headlight />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.2} position={[0, 4, 3]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.9} position={[-5, 1, -2]} scale={[3, 5, 1]} color="#bcd4ff" />
        <Lightformer form="rect" intensity={0.7} position={[5, 0, 1]} scale={[3, 5, 1]} color="#ffe2c0" />
      </Environment>
      <Suspense fallback={null}>
        <BoneModel {...props} />
      </Suspense>
      <CameraRig view={props.view} viewKey={props.viewKey} mirror={!!props.mirror !== !!props.viewLeft} radius={radius} />
      <OrbitControls makeDefault enablePan={false} enableDamping dampingFactor={0.09} rotateSpeed={0.9} minDistance={1.4} maxDistance={9} autoRotate={props.autoRotate} autoRotateSpeed={0.8} enabled={props.interactive !== false} />
    </Canvas>
  );
}

export const preloadBone = (file: string) => useGLTF.preload(modelUrl(file));

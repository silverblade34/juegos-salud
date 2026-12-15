import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useKTX2, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GuardiaCase } from "./cases";
import { MY } from "./sceneSpots";

/**
 * Paciente realista: avatares de Microsoft Rocketbox (licencia MIT) preparados con
 * scripts/prepare-patients.mjs. El modelo se acuesta en la camilla con su esqueleto y
 * los signos clínicos se aplican con huesos (párpados, boca, brazos, piernas), morphs
 * (respiración, embarazo) y un tinte de piel / labios / escleras por máscaras.
 */

export type AvatarId = "mujer-joven" | "mujer-mayor" | "varon-joven" | "varon-mayor";

export const avatarFor = (c: GuardiaCase): AvatarId => (c.patient.sex === "F" ? (c.patient.age >= 45 ? "mujer-mayor" : "mujer-joven") : c.patient.age >= 45 ? "varon-mayor" : "varon-joven");

const base = (id: AvatarId) => `/models/pacientes/${id}/`;
/** Transcodificador Basis (copiado de three/examples/jsm/libs/basis): local, funciona sin conexión */
const BASIS = "/basis/";

/** Altura de referencia (coronilla → tobillo) para que todos los avatares ocupen lo mismo en la camilla */
const BODY_LEN = 1.66;
/** Coronilla del paciente en la escena (cabeza hacia -X) */
const CROWN_X = -0.985;
/** Inclinación hacia delante (de pie) de brazo, antebrazo y mano: los apoya sobre el colchón sin hundirlos */
/** Flexión de los dedos (rad); poca para que las puntas no se hundan en el colchón */
const FINGER_CURL = -0.06;
const ARM_Z: [number, number, number] = (globalThis as { __armZ?: [number, number, number] }).__armZ ?? [0.2, 0.21, 0.3];

/* ------------------------------------------------------------ tintes */

export interface SkinTint {
  /** Multiplicador de color de la piel (cianosis, rubor) */
  skin: THREE.Color;
  /** 0..1 palidez (desatura y aclara) */
  pale: number;
  /** Color objetivo de los labios y cuánto aplicarlo */
  lip: THREE.Color;
  lipAmt: number;
  /** Multiplicador extra para las manos (acrocianosis) */
  hand: THREE.Color;
  /** Tinte de escleras (ictericia) */
  sclera: THREE.Color;
  scleraAmt: number;
  /** 0..1 habones rojos en la piel */
  hives: number;
  /** 0..1 piel moteada */
  mottled: number;
  /** 0..1 brillo de sudor */
  sweat: number;
}

type TintUniforms = {
  uSkin: { value: THREE.Color };
  uPale: { value: number };
  uLip: { value: THREE.Color };
  uLipAmt: { value: number };
  uHand: { value: THREE.Color };
  uSclera: { value: THREE.Color };
  uScleraAmt: { value: number };
  uHives: { value: number };
  uMottled: { value: number };
  uSweat: { value: number };
  uMask: { value: THREE.Texture };
};

function tintUniforms(mask: THREE.Texture): TintUniforms {
  return {
    uSkin: { value: new THREE.Color(1, 1, 1) },
    uPale: { value: 0 },
    uLip: { value: new THREE.Color("#b8625a") },
    uLipAmt: { value: 0 },
    uHand: { value: new THREE.Color(1, 1, 1) },
    uSclera: { value: new THREE.Color("#e3c766") },
    uScleraAmt: { value: 0 },
    uHives: { value: 0 },
    uMottled: { value: 0 },
    uSweat: { value: 0 },
    uMask: { value: mask }
  };
}

/** Inyecta el tinte clínico en un MeshStandardMaterial. `head` cambia el canal G: labios (cabeza) o manos (cuerpo). */
function withTint(mat: THREE.MeshStandardMaterial, u: TintUniforms, head: boolean) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uSkin; uniform float uPale; uniform vec3 uLip; uniform float uLipAmt; uniform vec3 uHand;
uniform vec3 uSclera; uniform float uScleraAmt; uniform float uHives; uniform float uMottled; uniform float uSweat;
uniform sampler2D uMask;
float gdHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gdNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gdHash(i), gdHash(i + vec2(1, 0)), f.x), mix(gdHash(i + vec2(0, 1)), gdHash(i + vec2(1, 1)), f.x), f.y); }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
{
  vec4 mk = texture2D(uMask, vMapUv);
  vec3 c = diffuseColor.rgb;
  float L = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 sk = mix(c, vec3(L) * vec3(1.05, 1.01, 0.98) * 1.08, uPale) * uSkin;
  ${
    head
      ? "sk = mix(sk, uLip * (0.55 + L * 0.9), smoothstep(0.35, 0.85, mk.g) * uLipAmt);"
      : "sk = mix(sk, sk * uHand, mk.g);"
  }
  // habones: manchas rojas elevadas; moteado: red violácea
  float n = gdNoise(vMapUv * 90.0);
  float wheal = smoothstep(0.62, 0.78, n) * uHives;
  sk = mix(sk, sk * vec3(1.18, 0.62, 0.62), wheal);
  float m = gdNoise(vMapUv * 55.0) * 0.6 + gdNoise(vMapUv * 140.0) * 0.4;
  float web = (1.0 - smoothstep(0.08, 0.22, abs(m - 0.5))) * uMottled;
  sk = mix(sk, sk * vec3(0.78, 0.62, 0.86), web * 0.85);
  c = mix(c, sk, mk.r);
  ${head ? "c = mix(c, mix(c, uSclera * (0.45 + L), uScleraAmt), mk.b);" : ""}
  diffuseColor.rgb = c;
}`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.22, uSweat * texture2D(uMask, vMapUv).r);`
      );
  };
  mat.customProgramCacheKey = () => (head ? "gd-skin-head" : "gd-skin-body");
}

/* ------------------------------------------------------------ pose */

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();

/** Gira el hueso para que apunte a su hijo en la dirección `dir` (en el espacio del modelo de pie) */
function aim(bone: THREE.Bone, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.updateWorldMatrix(true, true);
  const from = v1.setFromMatrixPosition(bone.matrixWorld);
  const cur = v2.setFromMatrixPosition(child.matrixWorld).sub(from).normalize();
  const delta = q1.setFromUnitVectors(cur, dir.clone().normalize());
  rotateWorld(bone, delta);
}

/** Aplica una rotación en espacio de mundo a un hueso (relativa a su estado actual) */
function rotateWorld(bone: THREE.Object3D, delta: THREE.Quaternion) {
  const parent = bone.parent!;
  parent.updateWorldMatrix(true, false);
  const pq = parent.getWorldQuaternion(q2);
  // local' = P^-1 · D · P · local
  bone.quaternion.premultiply(pq).premultiply(delta).premultiply(pq.clone().invert());
  bone.updateWorldMatrix(false, true);
}

export interface PatientRig {
  root: THREE.Group;
  /** Malla del cuerpo (lleva los morphs) */
  mesh: THREE.SkinnedMesh;
  /** Cuerpo, cabeza y pelo */
  meshes: THREE.SkinnedMesh[];
  /** Solo las mallas con piel (cuerpo y cabeza), para ubicar signos con raycasts */
  skin: THREE.SkinnedMesh[];
  bone: (name: string) => THREE.Bone;
  /** Posición de mundo de un hueso */
  at: (name: string) => THREE.Vector3;
  /** Pose de reposo (local) de cada hueso, para animar respecto a ella */
  rest: Map<THREE.Bone, THREE.Quaternion>;
  restScale: Map<THREE.Bone, THREE.Vector3>;
  head: THREE.MeshStandardMaterial;
  body: THREE.MeshStandardMaterial;
  uHead: TintUniforms;
  uBody: TintUniforms;
}

const RigContext = createContext<PatientRig | null>(null);
export const usePatientRig = () => useContext(RigContext);

/** Crea los morphs de respiración, abdomen y embarazo sobre la geometría (una vez por geometría) */
function addMorphs(mesh: THREE.SkinnedMesh) {
  const g = mesh.geometry;
  if (g.userData.gdMorphs) return;
  const pos = g.attributes.position;
  const si = g.attributes.skinIndex;
  const sw = g.attributes.skinWeight;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const idx = (n: string) => names.indexOf(n);
  const chest = new Set([idx("Bip01_Spine1"), idx("Bip01_Spine2")]);
  const belly = new Set([idx("Bip01_Spine"), idx("Bip01_Pelvis")]);
  // geometría → mundo en la pose de reposo (cm, de pie, Y arriba, frente +Z). La geometría viene
  // cuantizada (meshopt): la descuantización vive en las matrices inversas de los huesos, igual
  // para todos en reposo, así que basta con la de la pelvis.
  const pi = idx("Bip01_Pelvis");
  const T = new THREE.Matrix4()
    .copy(mesh.matrixWorld)
    .multiply(mesh.bindMatrixInverse)
    .multiply(mesh.skeleton.bones[pi].matrixWorld)
    .multiply(mesh.skeleton.boneInverses[pi])
    .multiply(mesh.bindMatrix);
  const toGeo = new THREE.Matrix3().setFromMatrix4(T).invert();
  const p = new THREE.Vector3();
  const boneAt = (n: string) => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.bones[idx(n)].matrixWorld);
  const pelvis = boneAt("Bip01_Pelvis");
  const spine2 = boneAt("Bip01_Spine2");
  const center = pelvis.clone().lerp(spine2, 0.45);
  const breath = new Float32Array(pos.count * 3);
  const abd = new Float32Array(pos.count * 3);
  const preg = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(T);
    let wc = 0;
    let wb = 0;
    for (let k = 0; k < 4; k++) {
      const b = si.getComponent(i, k);
      const w = sw.getComponent(i, k);
      if (chest.has(b)) wc += w;
      if (belly.has(b)) wb += w;
    }
    const front = THREE.MathUtils.smoothstep(p.z - center.z, -4, 8);
    breath[i * 3 + 2] = wc * front * 1.3;
    breath[i * 3 + 1] = wc * front * 0.25;
    abd[i * 3 + 2] = wb * front * 1.0;
    // vientre de 34 semanas: abultamiento centrado bajo el ombligo
    const dy = (p.y - (pelvis.y + 9)) / 19;
    const dx = p.x / 16;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1 && p.z > center.z - 2) {
      const k = Math.pow(1 - d2, 1.3) * THREE.MathUtils.smoothstep(p.z - center.z, -2, 10);
      preg[i * 3 + 2] = k * 15;
      preg[i * 3 + 1] = -k * 2;
    }
  }
  const toLocal = (arr: Float32Array) => {
    // los desplazamientos se calcularon en cm de mundo: pásalos al espacio de la geometría
    const m = toGeo;
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i += 3) {
      p.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix3(m);
      out[i] = p.x;
      out[i + 1] = p.y;
      out[i + 2] = p.z;
    }
    return new THREE.Float32BufferAttribute(out, 3);
  };
  g.morphAttributes.position = [toLocal(breath), toLocal(abd), toLocal(preg)];
  g.morphTargetsRelative = true;
  g.userData.gdMorphs = true;
}

const TEX = (id: AvatarId) => [`${base(id)}body.ktx2`, `${base(id)}head.ktx2`, `${base(id)}body_n.ktx2`, `${base(id)}head_n.ktx2`, `${base(id)}hair.ktx2`];
const MASKS = (id: AvatarId) => [`${base(id)}body_m.png`, `${base(id)}head_m.png`];
const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

/** Descarga por adelantado el avatar (p. ej. el del siguiente paciente) para que aparezca sin espera */
export function preloadPatient(id: AvatarId) {
  useLoader.preload(GLTFLoader, `${base(id)}model.glb`, withMeshopt);
  for (const url of TEX(id)) useKTX2.preload(url, BASIS);
  useTexture.preload(MASKS(id));
}

function usePatientModel(id: AvatarId, pregnant: boolean): PatientRig {
  const gltf = useLoader(GLTFLoader, `${base(id)}model.glb`, withMeshopt);
  const [bodyT, headT, bodyN, headN, hairT] = useKTX2(TEX(id), BASIS) as THREE.Texture[];
  const [bodyM, headM] = useTexture(MASKS(id));
  const t = { body: bodyT, head: headT, bodyN, headN, hair: hairT, bodyM, headM };

  return useMemo(() => {
    for (const tex of Object.values(t)) tex.anisotropy = 4;
    const root = new THREE.Group();
    const model = cloneSkinned(gltf.scene) as THREE.Group;
    // una malla por material (cuerpo, cabeza, pelo); comparten el esqueleto
    const meshes: THREE.SkinnedMesh[] = [];
    model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    const kind = (m: THREE.SkinnedMesh) => ((m.material as THREE.Material).name.match(/_(body|head|opacity)$/)?.[1] ?? "body") as "body" | "head" | "opacity";
    const mesh = meshes.find((m) => kind(m) === "body")!;
    const uBody = tintUniforms(t.bodyM);
    const uHead = tintUniforms(t.headM);
    const body = new THREE.MeshStandardMaterial({ map: t.body, normalMap: t.bodyN, roughness: 0.82, metalness: 0 });
    const head = new THREE.MeshStandardMaterial({ map: t.head, normalMap: t.headN, roughness: 0.55, metalness: 0 });
    const hair = new THREE.MeshStandardMaterial({ map: t.hair, roughness: 0.7, alphaTest: 0.4, side: THREE.DoubleSide });
    withTint(body, uBody, false);
    withTint(head, uHead, true);
    for (const m of meshes) {
      const k = kind(m);
      m.material = k === "head" ? head : k === "opacity" ? hair : body;
      m.castShadow = true;
      m.receiveShadow = k !== "opacity";
      m.frustumCulled = false;
    }

    const byName = new Map<string, THREE.Bone>();
    mesh.skeleton.bones.forEach((b) => byName.set(b.name, b));
    const bone = (n: string) => byName.get(`Bip01_${n}`)!;
    model.updateMatrixWorld(true);
    mesh.skeleton.update();
    addMorphs(mesh);
    mesh.updateMorphTargets();

    // ---- pose acostado (se calcula de pie y luego se gira todo el modelo)
    const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (const [s, sx] of [
      ["L", 1],
      ["R", -1]
    ] as const) {
      // brazos a los lados, apoyados en el colchón (de pie, -Z = hacia la espalda)
      aim(bone(`${s}_UpperArm`), bone(`${s}_Forearm`), D(0.1 * sx, -1, ARM_Z[0]));
      aim(bone(`${s}_Forearm`), bone(`${s}_Hand`), D(0.04 * sx, -1, ARM_Z[1]));
      aim(bone(`${s}_Hand`), bone(`${s}_Finger2`), D(0.0, -1, ARM_Z[2]));
      aim(bone(`${s}_Thigh`), bone(`${s}_Calf`), D(0.05 * sx, -1, 0));
      aim(bone(`${s}_Calf`), bone(`${s}_Foot`), D(0.02 * sx, -1, 0));
      // dedos ligeramente flexionados, mano relajada
      for (const f of ["1", "2", "3", "4"]) for (const j of ["", "1", "2"]) rotateWorld(bone(`${s}_Finger${f}${j}`), q1.setFromAxisAngle(D(sx, 0, 0), FINGER_CURL));
    }
    // cabeza apoyada en la almohada: leve flexión del cuello
    rotateWorld(bone("Neck"), q1.setFromAxisAngle(D(1, 0, 0), 0.2));
    model.updateMatrixWorld(true);

    // escala uniforme según la estatura de cada avatar
    const crownY = new THREE.Box3().setFromObject(model).max.y;
    const ankleY = v1.setFromMatrixPosition(bone("L_Foot").matrixWorld).y;
    const k = BODY_LEN / ((crownY - ankleY) / 100) / 100;
    // de pie (Y arriba, frente +Z, derecha del paciente -X) → acostado (cabeza -X, frente +Y, derecha +Z)
    const lay = new THREE.Matrix4().makeBasis(D(0, 0, -1), D(-1, 0, 0), D(0, 1, 0));
    model.quaternion.setFromRotationMatrix(lay);
    model.scale.setScalar(k);
    root.add(model);
    root.updateMatrixWorld(true);
    // apoyar: coronilla en CROWN_X y espalda sobre el colchón
    const box = new THREE.Box3().setFromObject(model);
    const pelvisW = v1.setFromMatrixPosition(bone("Pelvis").matrixWorld);
    model.position.set(CROWN_X - box.min.x, MY + 0.105 - pelvisW.y, -pelvisW.z);
    if (pregnant) mesh.morphTargetInfluences![2] = 1;
    root.updateMatrixWorld(true);

    const rest = new Map<THREE.Bone, THREE.Quaternion>();
    const restScale = new Map<THREE.Bone, THREE.Vector3>();
    mesh.skeleton.bones.forEach((b) => {
      rest.set(b, b.quaternion.clone());
      restScale.set(b, b.scale.clone());
    });
    for (const m of meshes) m.computeBoundingSphere();
    return {
      root,
      mesh,
      meshes,
      skin: meshes.filter((m) => kind(m) !== "opacity"),
      bone,
      at: (n: string) => new THREE.Vector3().setFromMatrixPosition(bone(n).matrixWorld),
      rest,
      restScale,
      head,
      body,
      uHead,
      uBody
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf, bodyT, headT, bodyN, headN, hairT, bodyM, headM, pregnant]);
}

export function RealPatient({ c, tint, breath, breathAmp, children }: { c: GuardiaCase; tint: SkinTint; breath: React.RefObject<number>; breathAmp: number; children?: ReactNode }) {
  const rig = usePatientModel(avatarFor(c), !!c.scene?.pregnant);
  const amp = useRef(breathAmp);
  amp.current = breathAmp;
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 2);
    for (const u of [rig.uHead, rig.uBody]) {
      u.uSkin.value.lerp(tint.skin, k);
      u.uPale.value += (tint.pale - u.uPale.value) * k;
      u.uLip.value.lerp(tint.lip, k);
      u.uLipAmt.value += (tint.lipAmt - u.uLipAmt.value) * k;
      u.uHand.value.lerp(tint.hand, k);
      u.uScleraAmt.value += (tint.scleraAmt - u.uScleraAmt.value) * k;
      u.uHives.value += (tint.hives - u.uHives.value) * k;
      u.uMottled.value += (tint.mottled - u.uMottled.value) * k;
      u.uSweat.value += (tint.sweat - u.uSweat.value) * k;
    }
    const inf = rig.mesh.morphTargetInfluences!;
    const b = breath.current ?? 0;
    inf[0] = b * amp.current;
    inf[1] = b * amp.current * 0.6;
  });
  // se muestra cuando sus shaders ya están compilados (en paralelo si la GPU lo permite):
  // así no se congela el cuadro en que aparece
  const { gl, camera, scene } = useThree();
  useLayoutEffect(() => {
    const model = rig.root.children[0];
    let alive = true;
    rig.root.visible = false;
    const show = () => {
      if (alive) rig.root.visible = true;
    };
    gl.compileAsync(model, camera, scene).then(show, show);
    return () => {
      alive = false;
    };
  }, [rig, gl, camera, scene]);
  useRigDebug(rig);
  return (
    <RigContext.Provider value={rig}>
      <primitive object={rig.root} />
      {children}
    </RigContext.Provider>
  );
}

/** Útil al calibrar: posiciones de los huesos principales en la escena */
export function useRigDebug(rig: PatientRig | null) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!rig || !import.meta.env.DEV) return;
    const names = ["Head", "Neck", "LEye", "REye", "MNose", "MJaw", "MUpperLip", "Spine2", "Spine1", "Spine", "Pelvis", "R_Clavicle", "R_UpperArm", "R_Forearm", "R_Hand", "R_Finger2", "R_Thigh", "R_Calf", "R_Foot", "R_Toe0", "L_UpperArm", "L_Hand", "L_Thigh", "L_Calf", "L_Foot"];
    const out: Record<string, number[]> = {};
    for (const n of names) out[n] = rig.at(n).toArray().map((x) => Math.round(x * 1000) / 1000);
    const box = new THREE.Box3().setFromObject(rig.root);
    out.box = [...box.min.toArray(), ...box.max.toArray()].map((x) => Math.round(x * 1000) / 1000);
    (window as unknown as { __rig: unknown; __rigObj: unknown; __THREE: unknown }).__rig = out;
    (window as unknown as { __rigObj: unknown }).__rigObj = rig;
    (window as unknown as { __THREE: unknown }).__THREE = THREE;
    force(1);
  }, [rig]);
}

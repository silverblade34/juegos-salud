import { Suspense, useEffect, useMemo, useRef } from "react";
import { RealPatient, avatarFor, usePatientRig, type AvatarId, type PatientRig, type SkinTint } from "./RealPatient";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { GuardiaCase, Vitals } from "./cases";
import type { Look } from "./signs";
import { MY, SPOTS, setLiveSpots, spotOf, type V3 } from "./sceneSpots";
import { clearPlastic, steel } from "./ErRoom";

/**
 * Paciente de la guardia: cuerpo realista (RealPatient) que respira a su FR, cambia de
 * color según perfusión, oxigenación y fiebre, y muestra los signos del examen físico.
 */

const LIP = new THREE.Color("#b8625a");
const LIP_BLUE = new THREE.Color("#5d6fa6");
const LIP_DRY = new THREE.Color("#c9a196");

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);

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

function useMats() {
  return useMemo(
    () => ({
      // relieves del cuello: piel neutra, se ven por la sombra que proyectan
      skin: new THREE.MeshStandardMaterial({ color: "#c98f72", roughness: 0.6 }),
      // sin transmisión: esa propiedad obliga a dibujar la escena dos veces por cuadro
      // gota: casi invisible salvo por el reflejo (clearcoat), toma el tono de la piel de abajo
      sweat: new THREE.MeshPhysicalMaterial({ color: "#e9c3ad", roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.32, envMapIntensity: 2.5, depthWrite: false }),
      glove: new THREE.MeshStandardMaterial({ color: "#7c6ee6", roughness: 0.45 })
    }),
    []
  );
}
type Mats = ReturnType<typeof useMats>;

export interface PatientProps {
  c: GuardiaCase;
  stability: number;
  vitals: Vitals;
  looks: Set<Look>;
  focus: Look | null;
  headExamined: boolean;
  uncovered: boolean;
}

export function ErPatient({ c, stability, vitals, looks, focus, uncovered }: PatientProps) {
  const breath = useRef(0);

  // tintes clínicos: palidez por inestabilidad, cianosis por SpO2, rubor por fiebre
  const tint = useMemo<SkinTint>(() => {
    const pale = Math.min(0.85, clamp01((60 - stability) / 60) * 0.6 + (looks.has("sweat") ? 0.3 : 0));
    const cyan = clamp01((94 - vitals.spo2) / 18);
    const flush = clamp01((vitals.temp - 37.8) / 1.6);
    const skin = new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.8, 0.88, 1.12), cyan * 0.8).lerp(new THREE.Color(1.1, 0.9, 0.88), flush * 0.6);
    const lip = LIP.clone().lerp(LIP_BLUE, clamp01((93 - vitals.spo2) / 15));
    if (looks.has("dry-mucosa") || looks.has("pale-mucosa")) lip.lerp(LIP_DRY, 0.7);
    if (looks.has("lips-swollen")) lip.lerp(new THREE.Color("#c4505f"), 0.5);
    const lipAmt = Math.max(clamp01((93 - vitals.spo2) / 15), looks.has("dry-mucosa") || looks.has("pale-mucosa") || looks.has("lips-swollen") ? 0.75 : 0);
    return {
      skin,
      pale,
      lip,
      lipAmt,
      hand: looks.has("cyanosis") ? new THREE.Color(0.72, 0.8, 1.15) : new THREE.Color(1, 1, 1),
      sclera: new THREE.Color("#e8c44f"),
      scleraAmt: looks.has("jaundice") ? 0.85 : 0,
      hives: looks.has("hives") ? 1 : 0,
      mottled: looks.has("mottled") ? 1 : 0,
      sweat: looks.has("sweat") || looks.has("tremor") ? 1 : 0
    };
  }, [stability, vitals.spo2, vitals.temp, looks]);

  const amp = looks.has("lungs-kussmaul") ? 2.2 : looks.has("lungs-shallow") || vitals.rr < 8 ? 0.35 : vitals.rr > 28 ? 0.8 : 1;

  useFrame(({ clock }) => {
    breath.current = Math.max(0, Math.sin(clock.elapsedTime * Math.PI * 2 * (vitals.rr / 60)));
  });

  return (
    <group>
      <Suspense fallback={null}>
        <RealPatient c={c} tint={tint} breath={breath} breathAmp={amp}>
          <PatientFx c={c} looks={looks} focus={focus} breath={breath} hr={vitals.hr} />
        </RealPatient>
      </Suspense>
      <Blanket uncovered={uncovered} />
    </group>
  );
}

/* ------------------------------------------------- signos sobre el cuerpo */

/** Casos en los que el paciente está somnoliento: ojos cerrados y boca entreabierta */
const DROWSY = new Set(["opioides", "sepsis"]);
/** Color de iris de cada avatar (para pintar pupilas puntiformes o dilatadas encima) */
const IRIS: Record<AvatarId, string> = { "mujer-joven": "#4a3322", "mujer-mayor": "#4b3b2a", "varon-joven": "#2b1d14", "varon-mayor": "#6f7756" };

const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);
/** Punto de la piel bajo (x, z), visto desde arriba; null si no hay malla ahí */
function surfaceAt(rig: PatientRig, x: number, z: number, near = 0.6): THREE.Vector3 | null {
  ray.set(new THREE.Vector3(x, MY + near, z), DOWN);
  ray.far = near + 0.3;
  const hit = ray.intersectObjects(rig.skin, false)[0];
  return hit ? hit.point.clone() : null;
}

/** Restaura la pose de reposo de un hueso y le aplica una rotación de mundo */
function poseBone(rig: PatientRig, name: string, axis: THREE.Vector3, angle: number) {
  const b = rig.bone(name);
  b.quaternion.copy(rig.rest.get(b)!);
  if (angle) {
    const parent = b.parent!;
    parent.updateWorldMatrix(true, false);
    const pq = parent.getWorldQuaternion(new THREE.Quaternion());
    const d = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    b.quaternion.premultiply(pq).premultiply(d).premultiply(pq.invert());
  }
}
const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);

/** Mueve un hueso facial (en mundo) desde su posición de reposo */
function shiftBone(rig: PatientRig, name: string, offset: THREE.Vector3 | null, toward?: string, k = 0) {
  const b = rig.bone(name);
  b.userData.p0 ??= b.position.clone();
  b.position.copy(b.userData.p0);
  b.updateMatrixWorld(true);
  if (!offset && !toward) return;
  const w = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  if (toward) w.lerp(rig.at(toward), k);
  if (offset) w.add(offset);
  b.position.copy(b.parent!.worldToLocal(w));
}

function scaleBone(rig: PatientRig, name: string, s: number, along = 1) {
  const b = rig.bone(name);
  const r = rig.restScale.get(b)!;
  b.scale.set(r.x * along, r.y * s, r.z * s);
}

function PatientFx({ c, looks, focus, breath, hr }: { c: GuardiaCase; looks: Set<Look>; focus: Look | null; breath: React.RefObject<number>; hr: number }) {
  const rig = usePatientRig();
  const m = useMats();
  if (!rig) return null;
  return <Fx rig={rig} m={m} c={c} looks={looks} focus={focus} breath={breath} hr={hr} />;
}

function Fx({ rig, m, c, looks, focus, breath, hr }: { rig: PatientRig; m: Mats; c: GuardiaCase; looks: Set<Look>; focus: Look | null; breath: React.RefObject<number>; hr: number }) {
  const avatar = avatarFor(c);
  // puntos de la piel calculados una vez sobre la pose de reposo
  const pts = useMemo(() => {
    rig.mesh.computeBoundingSphere();
    // dirección de la mirada: eje X local del hueso del ojo (rig Biped de Rocketbox)
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.bone("LEye").getWorldQuaternion(new THREE.Quaternion()));
    const eye = (s: "L" | "R") => {
      const center = rig.at(`${s}Eye`);
      // superficie real de la córnea: rayo desde delante del ojo hacia su centro
      ray.set(center.clone().addScaledVector(fwd, 0.05), fwd.clone().negate());
      ray.far = 0.05;
      const hit = ray.intersectObjects(rig.skin, false)[0];
      return { center, cornea: hit ? hit.point.clone() : center.clone().addScaledVector(fwd, 0.0125) };
    };
    const at = (x: number, z: number) => surfaceAt(rig, x, z);
    const head = rig.at("Head");
    const eyes = { L: eye("L"), R: eye("R") };
    const ex = eyes.R.center.x;
    const sweat = [
      [ex - 0.05, 0.0],
      [ex - 0.045, 0.035],
      [ex - 0.055, -0.03],
      [ex - 0.065, 0.015],
      [ex + 0.04, 0.05],
      [ex + 0.035, -0.052],
      [ex + 0.065, 0.04]
    ]
      .map(([x, z]) => at(x, z))
      .filter((p): p is THREE.Vector3 => !!p);
    const elbowR = rig.at("R_Forearm");
    const handR = rig.at("R_Hand");
    const tip = rig.at("R_Finger22");
    const neck = rig.at("Neck");
    // yugular externa: cara lateral derecha del cuello (+Z), de la mandíbula a la clavícula
    const side = (x: number, y: number) => {
      ray.set(new THREE.Vector3(x, y, 0.3), new THREE.Vector3(0, 0, -1));
      ray.far = 0.3;
      return ray.intersectObjects(rig.skin, false)[0]?.point.clone() ?? null;
    };
    const v3 = (p: THREE.Vector3 | null | undefined): V3 | null => (p ? [p.x, p.y, p.z] : null);
    const lift = (p: THREE.Vector3 | null) => (p ? p.clone().setY(p.y + 0.005) : null);
    const wristP = at(handR.x - 0.035, handR.z);
    // la cámara y las herramientas apuntan a la anatomía real de este avatar
    setLiveSpots({
      wrist: v3(wristP),
      hand: v3(at(tip.x - 0.03, tip.z)),
      elbowR: v3(at(elbowR.x + 0.01, elbowR.z)),
      ivSite: v3(at(THREE.MathUtils.lerp(elbowR.x, handR.x, 0.45), THREE.MathUtils.lerp(elbowR.z, handR.z, 0.45))),
      armR: v3(lift(at(elbowR.x, elbowR.z))),
      fossaR: v3(at(rig.at("Pelvis").x - 0.035, 0.075)),
      abdomen: v3(at(rig.at("Spine").x, 0)),
      knee: v3(rig.at("R_Calf")),
      nose: v3(at(rig.at("MNose").x, 0)),
      mouth: v3(at(rig.at("MUpperLip").x + 0.012, 0))
    });
    const veinPts = [-0.06, -0.04, -0.02, 0.0, 0.018].map((dx, i) => side(neck.x + dx, neck.y + 0.068 - i * 0.007)).filter((p): p is THREE.Vector3 => !!p);
    return {
      eyes,
      sweat,
      head,
      elbow: at(elbowR.x + 0.01, elbowR.z),
      iv: at(THREE.MathUtils.lerp(elbowR.x, handR.x, 0.45), THREE.MathUtils.lerp(elbowR.z, handR.z, 0.45)),
      wrist: wristP,
      nail: at(tip.x + 0.008, tip.z),
      knee: rig.at("R_Calf"),
      neck,
      veinPts,
      trachea: at(neck.x + 0.005, 0.0),
      scmA: [at(neck.x - 0.05, 0.045), at(neck.x + 0.05, 0.015)],
      scmB: [at(neck.x - 0.05, -0.045), at(neck.x + 0.05, -0.015)]
    };
  }, [rig]);

  const drowsy = DROWSY.has(c.id);
  const pupilLook = looks.has("pupils-pinpoint") ? "pinpoint" : looks.has("pupils-dilated") ? "dilated" : "normal";
  const examEyes = !!focus && (focus.startsWith("pupils") || focus === "pale-mucosa" || focus === "jaundice" || focus === "sunken-eyes");
  const penlight = !!focus?.startsWith("pupils");
  const pupils = useRef<(THREE.Mesh | null)[]>([]);
  const light = useRef<THREE.Group>(null);
  const blinkAt = useRef(2);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const b = breath.current ?? 0;
    // --- párpados: parpadeo natural; cerrados si está somnoliento (salvo que se examinen los ojos)
    let lid = drowsy && !examEyes ? 0.96 : 0;
    if (!lid) {
      if (t > blinkAt.current + 0.16) blinkAt.current = t + 2.5 + Math.random() * 3.5;
      const d = t - blinkAt.current;
      if (d > 0 && d < 0.16) lid = Math.sin((d / 0.16) * Math.PI) * 0.95;
    }
    for (const s of ["L", "R"]) {
      shiftBone(rig, `${s}EyeBlinkTop`, null, `${s}EyeBlinkBottom`, lid);
      // se baja el párpado inferior al buscar palidez conjuntival
      shiftBone(rig, `${s}EyeBlinkBottom`, focus === "pale-mucosa" ? new THREE.Vector3(0.004, -0.002, 0) : null);
    }
    // --- boca
    poseBone(rig, "MJaw", Z, drowsy ? -0.12 : 0);
    const swollen = looks.has("lips-swollen");
    for (const n of ["MUpperLip", "MBottomLip", "RUpperlip", "LUpperlip", "RMouthBottom", "LMouthBottom"]) {
      const bn = rig.bone(n);
      bn.scale.setScalar(swollen ? 1.7 : 1);
    }
    shiftBone(rig, "MUpperLip", swollen ? new THREE.Vector3(0, 0.004, 0) : null);
    shiftBone(rig, "MBottomLip", swollen ? new THREE.Vector3(0.002, 0.004, 0) : null);
    // comisura derecha caída (ACV izquierdo)
    shiftBone(rig, "RMouthCorner", looks.has("facial-droop") ? new THREE.Vector3(0.008, -0.004, 0.002) : null);
    // aleteo nasal con cada inspiración
    const nose = rig.bone("MNose");
    const flare = looks.has("nasal-flaring") ? 1 + b * 0.35 : 1;
    nose.scale.set(1, 1, flare);
    // edema facial: mejillas y párpados más llenos
    const edema = looks.has("face-edema");
    for (const n of ["LCheek", "RCheek"]) {
      rig.bone(n).scale.setScalar(edema ? 1.45 : 1);
      shiftBone(rig, n, edema ? new THREE.Vector3(0, 0.004, 0) : null);
    }

    // --- brazos: prueba de Barré (el derecho cae) y temblor fino
    let liftR = 0;
    let liftL = 0;
    if (focus === "arm-weak") {
      const ph = (t % 4.5) / 4.5;
      const up = ph < 0.2 ? ease(ph / 0.2) : ph < 0.8 ? 1 : 1 - ease((ph - 0.8) / 0.2);
      const fall = ph < 0.25 ? 1 : ph < 0.6 ? 1 - ease((ph - 0.25) / 0.35) : 0;
      liftR = up * 1.1 * fall + (ph > 0.2 && ph < 0.6 ? Math.sin(t * 30) * 0.015 : 0);
      liftL = up * 1.1;
    }
    poseBone(rig, "R_UpperArm", Z, liftR);
    poseBone(rig, "L_UpperArm", Z, liftL);
    const tremor = looks.has("tremor");
    for (const s of ["L", "R"]) poseBone(rig, `${s}_Hand`, X, tremor ? Math.sin(t * 55 + (s === "L" ? 1 : 0)) * 0.06 : 0);
    // edema: antebrazos/manos y piernas más gruesos
    const ed = looks.has("edema");
    for (const s of ["L", "R"]) {
      scaleBone(rig, `${s}_Calf`, ed ? 1.25 : 1);
      scaleBone(rig, `${s}_Foot`, ed ? 1.12 : 1, ed ? 1.05 : 1);
    }
    // --- reflejo rotuliano exaltado
    let kick = 0;
    if (focus === "hyperreflexia") {
      const tt = t % 1.8;
      kick = tt > 0.17 && tt < 0.75 ? Math.sin(((tt - 0.17) / 0.58) * Math.PI) * 0.45 : 0;
    }
    poseBone(rig, "R_Calf", Z, kick);
    rig.root.updateMatrixWorld(true);

    // --- pupilas y linterna
    const side = Math.floor(t / 1.6) % 2 === 0 ? 1 : -1;
    const lit = penlight && t % 1.6 > 0.3;
    if (light.current) {
      light.current.visible = penlight;
      const e = side > 0 ? pts.eyes.R.cornea : pts.eyes.L.cornea;
      light.current.position.copy(e);
    }
    const target = pupilLook === "pinpoint" ? 0.0007 : pupilLook === "dilated" ? 0.0042 : lit ? 0.0011 : 0.0023;
    for (const pm of pupils.current) if (pm) pm.scale.setScalar(THREE.MathUtils.lerp(pm.scale.x, target / 0.002, 0.15));
  });

  // al desmontar, devolver los huesos a su reposo
  useEffect(
    () => () => {
      rig.mesh.skeleton.bones.forEach((b) => {
        b.quaternion.copy(rig.rest.get(b)!);
        b.scale.copy(rig.restScale.get(b)!);
        if (b.userData.p0) b.position.copy(b.userData.p0);
      });
    },
    [rig]
  );

  const showPupils = pupilLook !== "normal" || penlight;
  const eyeList = [pts.eyes.R, pts.eyes.L];
  return (
    <group>
      {/* pupilas pintadas sobre el iris (miosis, midriasis o reacción a la luz) */}
      {showPupils &&
        eyeList.map((e, i) => {
          const n = e.cornea.clone().sub(e.center).normalize();
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
          return (
            <group key={i} position={e.cornea.clone().addScaledVector(n, 0.0004)} quaternion={q}>
              <mesh renderOrder={3}>
                <circleGeometry args={[0.0052, 28]} />
                <meshStandardMaterial color={IRIS[avatar]} roughness={0.25} polygonOffset polygonOffsetFactor={-2} />
              </mesh>
              <mesh
                ref={(el) => {
                  pupils.current[i] = el;
                }}
                position={[0, 0, 0.0002]}
                renderOrder={4}
              >
                <circleGeometry args={[0.002, 24]} />
                <meshBasicMaterial color="#030303" polygonOffset polygonOffsetFactor={-3} />
              </mesh>
              <mesh position={[-0.0016, 0.0016, 0.0004]} renderOrder={5}>
                <circleGeometry args={[0.0007, 10]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.85} />
              </mesh>
            </group>
          );
        })}
      {/* linterna de exploración pupilar */}
      <group ref={light} visible={false}>
        <group position={[-0.05, 0.12, 0]} rotation-z={0.75}>
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.0045, 0.0045, 0.06, 14]} />
            <primitive object={steel} attach="material" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.005, 12, 10]} />
            <meshBasicMaterial color="#fffbe6" toneMapped={false} />
          </mesh>
        </group>
        <mesh position={[0, 0.004, 0]} rotation-x={-Math.PI / 2} renderOrder={6}>
          <circleGeometry args={[0.02, 28]} />
          <meshBasicMaterial color="#fff3b0" transparent opacity={0.12} depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <pointLight position={[-0.02, 0.06, 0]} intensity={0.25} distance={0.25} color="#fff4d6" />
      </group>
      {/* ojos hundidos: sombra en las órbitas */}
      {looks.has("sunken-eyes") &&
        eyeList.map((e, i) => (
          <mesh key={i} position={e.cornea.clone().add(new THREE.Vector3(0, 0.004, 0))} rotation-x={-Math.PI / 2} renderOrder={2}>
            <ringGeometry args={[0.012, 0.024, 32]} />
            <meshBasicMaterial color="#4a3440" transparent opacity={0.32} depthWrite={false} />
          </mesh>
        ))}
      {/* conjuntiva pálida al bajar el párpado */}
      {looks.has("pale-mucosa") &&
        focus === "pale-mucosa" &&
        eyeList.map((e, i) => (
          <mesh key={i} position={e.cornea.clone().add(new THREE.Vector3(0.011, -0.002, 0))} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.0022, 0.014, 4, 8]} />
            <meshStandardMaterial color="#ecd3cd" roughness={0.4} />
          </mesh>
        ))}
      {/* gotas de sudor en frente y mejillas */}
      {(looks.has("sweat") || looks.has("tremor")) &&
        pts.sweat.map((p, i) => (
          <mesh key={i} material={m.sweat} position={p.clone().add(new THREE.Vector3(0, 0.001, 0))} scale={[1, 0.5, 1]}>
            <sphereGeometry args={[0.0032, 10, 8]} />
          </mesh>
        ))}
      <NeckFx m={m} looks={looks} breath={breath} pts={pts} />
      {/* marcas de punción en el pliegue del codo */}
      {looks.has("puncture") && pts.elbow && (
        <group position={pts.elbow}>
          {[
            [0, 0],
            [0.01, 0.005],
            [-0.008, -0.004],
            [0.017, -0.003]
          ].map(([x, z]) => (
            <mesh key={`${x}${z}`} position={[x, 0.0005, z]}>
              <sphereGeometry args={[0.0018, 8, 6]} />
              <meshStandardMaterial color="#6b1010" />
            </mesh>
          ))}
          <mesh scale={[1.5, 0.18, 1]}>
            <sphereGeometry args={[0.016, 16, 10]} />
            <meshStandardMaterial color="#6b5a8a" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* sitio de la vía: catéter con apósito y enrojecimiento si hay reacción */}
      {pts.iv && (looks.has("iv-redness") || c.id === "reaccion-transfusional") && (
        <group position={pts.iv}>
          <mesh scale={[1.25, 0.12, 0.9]}>
            <sphereGeometry args={[0.016, 16, 10]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.5} transparent opacity={0.85} />
          </mesh>
          {looks.has("iv-redness") && (
            <mesh scale={[1.9, 0.14, 1.3]} position={[0, -0.001, 0]}>
              <sphereGeometry args={[0.02, 20, 12]} />
              <meshStandardMaterial color="#e2524d" emissive="#b91c1c" emissiveIntensity={0.35} transparent opacity={0.55} depthWrite={false} />
            </mesh>
          )}
        </group>
      )}
      {focus === "cap-refill" && pts.nail && <CapRefill m={m} at={pts.nail} />}
      {focus === "pulses" && pts.wrist && <PulseCheck m={m} hr={hr} at={pts.wrist} />}
      {focus === "hyperreflexia" && <ReflexHammer knee={pts.knee} />}
    </group>
  );
}

type FxPoints = {
  neck: THREE.Vector3;
  veinPts: THREE.Vector3[];
  trachea: THREE.Vector3 | null;
  scmA: (THREE.Vector3 | null)[];
  scmB: (THREE.Vector3 | null)[];
};

function NeckFx({ m, looks, breath, pts }: { m: Mats; looks: Set<Look>; breath: React.RefObject<number>; pts: FxPoints }) {
  const cords = useRef<THREE.Group>(null);
  const vein = useRef<THREE.MeshStandardMaterial>(null);
  const jvd = looks.has("neck-jvd");
  useFrame(({ clock }) => {
    if (cords.current) cords.current.scale.setScalar(1 + (breath.current ?? 0) * 0.4);
    if (vein.current) vein.current.emissiveIntensity = 0.15 + Math.max(0, Math.sin(clock.elapsedTime * 6)) * 0.4;
  });
  const veinGeo = useMemo(() => {
    if (pts.veinPts.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(pts.veinPts.map((p) => p.clone().add(new THREE.Vector3(0, 0, -0.001))));
    return new THREE.TubeGeometry(curve, 24, 0.0038, 8, false);
  }, [pts]);
  const cord = (a: THREE.Vector3 | null, b: THREE.Vector3 | null, key: string) => {
    if (!a || !b) return null;
    const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.002, 0));
    const dir = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return (
      <mesh key={key} position={mid} quaternion={q} material={m.skin}>
        <capsuleGeometry args={[0.0075, dir.length(), 6, 12]} />
      </mesh>
    );
  };
  return (
    <group>
      {jvd && veinGeo && (
        <mesh geometry={veinGeo}>
          <meshStandardMaterial ref={vein} color="#8a6f8c" emissive="#4c1d95" emissiveIntensity={0.2} roughness={0.5} />
        </mesh>
      )}
      {/* tráquea desviada a la derecha (+Z) en el neumotórax a tensión: se ve "por transparencia" */}
      {jvd && pts.trachea && (
        <group position={pts.trachea.clone().add(new THREE.Vector3(0, -0.02, 0))}>
          <mesh position={[0, 0, 0.022]} rotation-z={Math.PI / 2} renderOrder={8}>
            <cylinderGeometry args={[0.01, 0.01, 0.075, 16, 1, true]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={0.45} depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          {/* línea media de referencia */}
          <mesh position={[0, 0.012, 0]} rotation-z={Math.PI / 2} renderOrder={8}>
            <cylinderGeometry args={[0.0012, 0.0012, 0.09, 6]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthTest={false} depthWrite={false} />
          </mesh>
        </group>
      )}
      {looks.has("neck-accessory") && (
        <group ref={cords}>
          {cord(pts.scmA[0], pts.scmA[1], "a")}
          {cord(pts.scmB[0], pts.scmB[1], "b")}
        </group>
      )}
    </group>
  );
}

/** Martillo de reflejos golpeando bajo la rótula */
function ReflexHammer({ knee }: { knee: THREE.Vector3 }) {
  const hammer = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime % 1.8;
    if (hammer.current) hammer.current.position.y = knee.y + (t < 0.15 ? 0.2 - (t / 0.15) * 0.09 : 0.11 + Math.min(1, (t - 0.15) / 0.5) * 0.09);
  });
  return (
    <group ref={hammer} position={[knee.x + 0.04, knee.y + 0.2, knee.z]}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.013, 0.013, 0.05, 20]} />
        <meshStandardMaterial color="#e11d48" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.06, 0.04]} rotation-x={-0.6}>
        <cylinderGeometry args={[0.004, 0.004, 0.15, 10]} />
        <primitive object={steel} attach="material" />
      </mesh>
    </group>
  );
}

/** Llenado capilar: se presiona la uña y se ve cuánto tarda en recuperar el color */
function CapRefill({ m, at }: { m: Mats; at: THREE.Vector3 }) {
  const press = useRef<THREE.Mesh>(null);
  const blanch = useRef<THREE.MeshBasicMaterial>(null);
  const refill = 4;
  useFrame(({ clock }) => {
    const T = 1.6 + refill + 1;
    const t = clock.elapsedTime % T;
    const down = t < 1.6 ? Math.min(1, t / 0.3) * (t > 1.3 ? (1.6 - t) / 0.3 : 1) : 0;
    if (press.current) press.current.position.y = 0.03 - down * 0.02;
    if (blanch.current) blanch.current.opacity = t < 1.6 ? Math.min(1, t / 0.3) * 0.95 : Math.max(0, 0.95 * (1 - (t - 1.6) / refill));
  });
  return (
    <group position={at}>
      <mesh position={[0, 0.0012, 0]} rotation-x={-Math.PI / 2} renderOrder={5}>
        <circleGeometry args={[0.0062, 20]} />
        <meshBasicMaterial ref={blanch} color="#fff6f0" transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={press} material={m.glove} position={[0, 0.03, 0]} scale={[1, 0.8, 1]}>
        <sphereGeometry args={[0.01, 16, 12]} />
      </mesh>
    </group>
  );
}

/** Dos dedos sobre el pulso radial y una onda en cada latido */
function PulseCheck({ m, hr, at }: { m: Mats; hr: number; at: THREE.Vector3 }) {
  const ring = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const ph = ((clock.elapsedTime * hr) / 60) % 1;
    if (ring.current) ring.current.scale.setScalar(0.5 + ph * 1.6);
    if (mat.current) mat.current.opacity = 0.8 * (1 - ph);
  });
  return (
    <group position={at}>
      {[-0.012, 0.012].map((x) => (
        <mesh key={x} material={m.glove} position={[x, 0.01, 0]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.008, 0.028, 4, 10]} />
        </mesh>
      ))}
      <mesh ref={ring} position={[0, 0.002, 0]} rotation-x={-Math.PI / 2} renderOrder={6}>
        <ringGeometry args={[0.016, 0.02, 32]} />
        <meshBasicMaterial ref={mat} color="#f43f5e" transparent depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
}

/* ---------------------------------------------------------------- frazada */

/** Frazada que cae sobre las piernas; se dobla a los pies al examinar extremidades */
function Blanket({ uncovered }: { uncovered: boolean }) {
  const g = useRef<THREE.Group>(null);
  const roll = useRef<THREE.Mesh>(null);
  // cubre desde la mitad del muslo hasta más allá de los pies (que apuntan hacia arriba)
  const START = 0.06;
  const END = 0.96;
  const geo = useMemo(() => {
    const L = END - START;
    const W = 1.0;
    const geo = new THREE.PlaneGeometry(L, W, 90, 50);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    // perfil a lo largo: muslos, piernas y el bulto de los pies (que apuntan hacia arriba)
    const legTop = (gx: number) =>
      gx < 0.3 ? 0.235 - (gx / 0.3) * 0.02 : gx < 0.6 ? 0.215 - ((gx - 0.3) / 0.3) * 0.03 : gx < 0.76 ? 0.185 + ease(clamp01((gx - 0.6) / 0.14)) * 0.17 : 0.355 - ease(clamp01((gx - 0.8) / 0.16)) * 0.31;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i) - L / 2; // local: [-L, 0], el origen está en los pies
      const gx = END + lx;
      let z = p.getZ(i);
      // un solo bulto suave sobre ambas piernas que cae hacia los costados
      const h = legTop(gx) * (1 - ease(clamp01((Math.abs(z) - 0.15) / 0.2)));
      let y = Math.max(h, 0.014);
      const over = Math.abs(z) - 0.4;
      if (over > 0) {
        y = 0.014 - over * 1.2;
        z = Math.sign(z) * (0.405 + over * 0.12);
      } else if (over > -0.06) y = Math.min(y, 0.014 + (-over / 0.06) * (y - 0.014));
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
      {(focus === "abd-palpate" || focus === "abd-rebound") && <Palpation rebound={focus === "abd-rebound"} at={focus === "abd-rebound" ? spotOf("fossaR") : spotOf("abdomen")} />}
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

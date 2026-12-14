import { useEffect, useMemo, useState } from "react";
import { BONES, type V3, type View } from "../bones";
import { BoneViewer, type Marker } from "../BoneViewer";

/** Herramienta de desarrollo (/dev/huesos): toca el modelo para fijar la posición de cada accidente óseo. */

const KEY = "saludplay.osteo.picks";
const VIEWS: View[] = ["ant", "post", "lat", "med", "sup", "inf"];

export default function LandmarkPicker() {
  const [boneId, setBoneId] = useState(() => new URLSearchParams(location.search).get("b") ?? BONES[0].id);
  const bone = BONES.find((b) => b.id === boneId)!;
  const [picks, setPicks] = useState<Record<string, V3>>(() => JSON.parse(localStorage.getItem(KEY) ?? "{}"));
  const [cur, setCur] = useState(0);
  const [view, setView] = useState<View>(bone.view);
  const [vk, setVk] = useState(0);
  const [mesh, setMesh] = useState("");

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(picks));
    (window as unknown as { __picks: unknown }).__picks = picks;
  }, [picks]);
  useEffect(() => {
    setCur(0);
    setView(bone.view);
    setVk((k) => k + 1);
  }, [boneId, bone.view]);

  const key = (id: string) => `${bone.id}:${id}`;
  const posOf = (id: string) => picks[key(id)] ?? bone.landmarks.find((l) => l.id === id)?.pos;
  const markers: Marker[] = useMemo(
    () =>
      bone.landmarks
        .map((l, i) => ({ l, i, p: posOf(l.id) }))
        .filter((x) => x.p)
        .map(({ l, i, p }) => ({ id: l.id, pos: p!, tone: i === cur ? "target" : "info", label: `${i + 1}` })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bone, picks, cur]
  );

  return (
    <div style={{ position: "fixed", inset: 0, display: "grid", gridTemplateColumns: "1fr 340px", background: "#0b1220" }}>
      <div style={{ position: "relative" }}>
        <BoneViewer
          file={bone.file}
          view={view}
          viewKey={vk}
          markers={markers}
          onTap={(p, m) => {
            setMesh(m);
            const l = bone.landmarks[cur];
            if (!l) return;
            setPicks((s) => ({ ...s, [key(l.id)]: p.map((v) => Math.round(v * 10) / 10) as V3 }));
            setCur((c) => Math.min(c + 1, bone.landmarks.length - 1));
          }}
        />
        <div style={{ position: "fixed", bottom: 8, right: 8, width: 330, display: "flex", gap: 4, flexWrap: "wrap" }}>
          {BONES.map((b) => (
            <button key={b.id} className="btn btn--sm" aria-pressed={b.id === boneId} onClick={() => setBoneId(b.id)} data-bone={b.id}>
              {b.id} {b.landmarks.filter((l) => picks[`${b.id}:${l.id}`] || l.pos).length}/{b.landmarks.length}
            </button>
          ))}
        </div>
        <div style={{ position: "absolute", bottom: 8, left: 8, display: "flex", gap: 4 }}>
          {VIEWS.map((v) => (
            <button key={v} className="btn btn--sm" data-view={v} onClick={() => { setView(v); setVk((k) => k + 1); }}>
              {v}
            </button>
          ))}
          <span className="subtle">{mesh}</span>
        </div>
      </div>
      <ol style={{ overflow: "auto", padding: "12px 12px 12px 34px", fontSize: 13, margin: 0 }}>
        {bone.landmarks.map((l, i) => (
          <li key={l.id} onClick={() => setCur(i)} data-lm={l.id} style={{ cursor: "pointer", padding: "3px 0", color: i === cur ? "#f59e0b" : posOf(l.id) ? "#9fb0c8" : "#fff", fontWeight: i === cur ? 700 : 400 }}>
            {l.name} <span className="subtle">({l.view})</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

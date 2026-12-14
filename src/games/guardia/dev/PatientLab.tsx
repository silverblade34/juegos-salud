import { Suspense, lazy, useState } from "react";
import { CASES, REGIONS, getCase } from "../cases";
import { vitalsAt } from "../engine";
import { signsOf } from "../signs";
import "../guardia.css";

const ErScene = lazy(() => import("../ErScene"));

/** Solo desarrollo (/dev/paciente): revisar el paciente 3D y cada signo por caso */
export default function PatientLab() {
  const q = new URLSearchParams(location.search);
  const [caseId, setCaseId] = useState(q.get("caso") ?? CASES[0].id);
  const [stability, setStability] = useState(Number(q.get("est") ?? 60));
  const [all, setAll] = useState(q.get("todo") !== "0");
  const [focus, setFocus] = useState<string | null>(q.get("foco"));
  const c = getCase(caseId);
  const signs = signsOf(caseId);
  return (
    <div className="container" style={{ padding: "16px 0", display: "grid", gap: 12 }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <select value={caseId} onChange={(e) => { setCaseId(e.target.value); setFocus(null); }}>
          {CASES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.id} · {x.patient.name} {x.patient.age} {x.patient.sex}
            </option>
          ))}
        </select>
        <label>
          Estabilidad {stability} <input type="range" min={0} max={100} value={stability} onChange={(e) => setStability(Number(e.target.value))} />
        </label>
        <label>
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> examinado
        </label>
        {signs.map((s) => (
          <button key={s.id} className="gd-chip" onClick={() => setFocus(s.id)} data-sign={s.look}>
            {s.look}
          </button>
        ))}
        <button className="gd-chip" onClick={() => setFocus(null)}>sin foco</button>
      </div>
      <div className="gd-scene" style={{ height: "78dvh" }}>
        <Suspense fallback={null}>
          <ErScene
            key={caseId}
            c={c}
            stability={stability}
            vitals={vitalsAt(c, stability, 0)}
            exams={[]}
            treatments={q.get("trat")?.split(",") ?? []}
            explored={all ? REGIONS.map((r) => r.id) : []}
            pulse={null}
            canExplore={!all}
            focus={focus}
            onFocus={setFocus}
          />
        </Suspense>
      </div>
    </div>
  );
}

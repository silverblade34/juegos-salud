import { Mascot, type MascotMood } from "../Mascot";
import { FunLoader } from "../FunLoader";

const MOODS: MascotMood[] = ["idle", "wave", "run", "happy", "think", "sleep"];

/** Solo desarrollo (/dev/mascota): todos los estados de Pulsito y el loader */
export default function MascotGallery() {
  return (
    <div className="container" style={{ padding: "24px 0", display: "grid", gap: 24 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
        {MOODS.map((m) => (
          <div key={m} className="panel panel--pad" style={{ display: "grid", placeItems: "center", gap: 8 }}>
            <Mascot mood={m} size={120} />
            <code>{m}</code>
          </div>
        ))}
      </div>
      <div className="panel">
        <FunLoader delay={0} />
      </div>
    </div>
  );
}

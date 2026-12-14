import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DoorOpen } from "lucide-react";
import { Button } from "@/ui/Button";

export default function JoinPage() {
  const [code, setCode] = useState("");
  const nav = useNavigate();
  return (
    <div className="container" style={{ maxWidth: 480, padding: "48px 0" }}>
      <form className="panel panel--pad stack" onSubmit={(e) => { e.preventDefault(); if (code.trim()) nav(`/sala/${code.trim()}`); }}>
        <DoorOpen color="var(--accent)" />
        <h2>Unirse a una sala</h2>
        <p className="muted">Escribe el código que te compartió tu compañero, o abre directamente el link que te enviaron.</p>
        <input className="input" style={{ textTransform: "uppercase", letterSpacing: "0.2em", fontWeight: 600, textAlign: "center", fontSize: 20, height: 54 }} maxLength={8} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7P2QX" autoFocus />
        <Button variant="primary" size="lg" type="submit" disabled={code.trim().length < 4}>
          Entrar
        </Button>
      </form>
    </div>
  );
}

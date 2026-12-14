import { useState } from "react";
import { useProfile } from "@/core/identity/profile";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { Button } from "@/ui/Button";
import { Modal } from "@/ui/Modal";

/** Pide un apodo (los invitados entran sin cuenta, solo con su nombre) */
export function NameDialog({ onDone, onCancel, title = "¿Cómo te llamas?" }: { onDone: (name: string) => void; onCancel?: () => void; title?: string }) {
  const profile = useProfile();
  const { setName } = useRoomIdentity();
  const [value, setValue] = useState(profile.name);
  const submit = () => {
    const v = value.trim();
    if (!v) return;
    setName(v);
    onDone(v.slice(0, 24));
  };
  return (
    <Modal onClose={onCancel}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <h3>{title}</h3>
        <p className="muted">Así te verán tus compañeros en la sala.</p>
        <input className="input" autoFocus maxLength={24} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Tu nombre o apodo" />
        <div className="row" style={{ justifyContent: "flex-end" }}>
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancelar
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!value.trim()}>
            Continuar
          </Button>
        </div>
      </form>
    </Modal>
  );
}

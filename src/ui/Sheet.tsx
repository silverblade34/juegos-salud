import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "./sheet.css";

/** Hoja inferior estilo app nativa (en escritorio se muestra como panel lateral) */
export function Sheet({ open, onClose, title, children, dismissible = true }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; dismissible?: boolean }) {
  useEffect(() => {
    if (!open || !dismissible) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose, dismissible]);
  return createPortal(
    <div className={`sheet-root ${open ? "is-open" : ""}`} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={() => dismissible && onClose()} />
      <section className="sheet" role="dialog" aria-modal>
        <div className="sheet__grip" aria-hidden />
        <header className="sheet__head">
          <div className="sheet__title">{title}</div>
          {dismissible && (
            <button type="button" className="sheet__close" onClick={onClose} aria-label="Cerrar">
              <X size={18} />
            </button>
          )}
        </header>
        <div className="sheet__body">{children}</div>
      </section>
    </div>,
    document.body
  );
}

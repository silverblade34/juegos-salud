import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./ui.css";

export function Modal({ children, onClose, accent }: { children: ReactNode; onClose?: () => void; accent?: string }) {
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal panel panel--pad" role="dialog" aria-modal style={accent ? { borderTop: `3px solid ${accent}` } : undefined}>
        {children}
      </div>
    </div>,
    document.body
  );
}

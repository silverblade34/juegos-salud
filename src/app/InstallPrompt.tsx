import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/ui/Button";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "saludplay.install.dismissed";
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Invitación a instalar la PWA. Android/Chrome usan el evento nativo;
 *  en iPhone se muestran instrucciones porque Safari no lo soporta. */
export function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      /* sin almacenamiento */
    }
    if (dismissed || isStandalone()) return;
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", h);
    if (isIos()) setShow(true);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  if (!show) return null;
  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* sin almacenamiento */
    }
  };
  return (
    <div className="toast panel" role="dialog" aria-label="Instalar aplicación">
      <div className="stack" style={{ ["--gap" as string]: "4px" }}>
        <strong>Instala SaludPlay</strong>
        <span className="muted" style={{ fontSize: 13 }}>
          {evt ? "Ábrela como app y juega sin conexión." : <>En Safari toca <Share size={13} style={{ verticalAlign: -2 }} /> Compartir y luego "Agregar a inicio".</>}
        </span>
      </div>
      {evt && (
        <Button size="sm" variant="primary" icon={<Download size={16} />} onClick={async () => { await evt.prompt(); close(); }}>
          Instalar
        </Button>
      )}
      <Button size="sm" variant="ghost" iconOnly icon={<X size={16} />} onClick={close} aria-label="Cerrar" />
    </div>
  );
}

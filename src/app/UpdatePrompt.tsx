import { useRegisterSW } from "virtual:pwa-register/react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/ui/Button";

/** Avisa cuando hay una versión nueva de la app descargada */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW();
  if (!needRefresh) return null;
  const applyUpdate = async () => {
    setNeedRefresh(false);
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg?.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      await updateServiceWorker(true);
    } catch {
      // fallback abajo
    }
    window.setTimeout(() => window.location.reload(), 350);
  };
  return (
    <div className="toast panel toast--top" role="status">
      <span>Hay una nueva versión disponible.</span>
      <Button size="sm" variant="primary" icon={<RefreshCw size={16} />} onClick={applyUpdate}>
        Actualizar
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
        Luego
      </Button>
    </div>
  );
}

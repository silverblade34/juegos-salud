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
  return (
    <div className="toast panel toast--top" role="status">
      <span>Hay una nueva versión disponible.</span>
      <Button size="sm" variant="primary" icon={<RefreshCw size={16} />} onClick={() => updateServiceWorker(true)}>
        Actualizar
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
        Luego
      </Button>
    </div>
  );
}

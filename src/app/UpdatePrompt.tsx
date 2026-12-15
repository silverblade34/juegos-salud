import { useEffect } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

/** Aplica automáticamente nuevas versiones de la app al detectarse */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW();
  useEffect(() => {
    if (needRefresh) updateServiceWorker(true);
  }, [needRefresh, updateServiceWorker]);
  return null;
}

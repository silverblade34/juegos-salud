import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Download, EllipsisVertical, ExternalLink, ListOrdered, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { Button } from "@/ui/Button";
import { InstallGuide, type GuidePlatform } from "./install/InstallGuide";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SNOOZE_KEY = "saludplay.install.snoozedUntil";
const SNOOZE_DAYS = 7;
/** Tiempo que esperamos al evento nativo antes de mostrar instrucciones manuales */
const NATIVE_WAIT_MS = 2500;

/* ── Evento nativo capturado a nivel de módulo: llega una sola vez por carga
      y no debe perderse si el usuario entra a un juego (fuera del AppShell). ── */
let deferred: BIPEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
const useDeferred = () => useSyncExternalStore(subscribe, () => deferred);
const useInstalled = () => useSyncExternalStore(subscribe, () => installed);

/* ── Detección de plataforma ── */
type Platform = "ios" | "ios-other" | "android" | "in-app" | "mac-safari" | "desktop" | "unsupported";

function detect(): Platform {
  const ua = navigator.userAgent;
  const iOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Bytedance|Snapchat|Twitter|LinkedInApp|; wv\)/i.test(ua)) return "in-app";
  if (iOS) return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) ? "ios-other" : "ios";
  if (/android/i.test(ua)) return "android";
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return "mac-safari";
  if (/Chrome|Chromium|Edg/.test(ua)) return "desktop";
  return "unsupported"; // p. ej. Firefox de escritorio: no permite instalar PWAs
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: fullscreen)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

function isSnoozed() {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}
function snooze() {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 864e5));
  } catch {
    /* sin almacenamiento */
  }
}

const Ico = ({ children }: { children: ReactNode }) => <span className="install-banner__ico">{children}</span>;

function manualSteps(p: Platform): ReactNode {
  switch (p) {
    case "ios":
    case "ios-other":
      return (
        <>
          Toca <Ico><Share size={14} /></Ico> <b>Compartir</b> y luego <Ico><SquarePlus size={14} /></Ico> <b>Agregar a inicio</b>.
        </>
      );
    case "android":
      return (
        <>
          Abre el menú <Ico><EllipsisVertical size={14} /></Ico> del navegador y elige <b>Instalar app</b> o <b>Agregar a pantalla de inicio</b>.
        </>
      );
    case "mac-safari":
      return (
        <>
          Haz clic en <Ico><Share size={14} /></Ico> <b>Compartir</b> y elige <b>Añadir al Dock</b>.
        </>
      );
    case "in-app":
      return (
        <>
          Estás en el navegador de otra app. Abre <Ico><ExternalLink size={14} /></Ico> este enlace en <b>Chrome</b> o <b>Safari</b> para poder instalarla.
        </>
      );
    default:
      return (
        <>
          Busca el ícono <Ico><Download size={14} /></Ico> <b>Instalar</b> en la barra de direcciones.
        </>
      );
  }
}

/** Banner que, al entrar, recomienda instalar la PWA para una mejor experiencia.
 *  Usa el diálogo nativo cuando existe (Chrome/Edge/Android) y, si no,
 *  muestra los pasos manuales según el navegador. Al cerrarlo vuelve en 7 días. */
/** Solo en desarrollo: /?guia-instalar=ios|android|mac-safari|desktop|in-app abre la guía directamente */
function DevGuide() {
  const p = new URLSearchParams(location.search).get("guia-instalar") as GuidePlatform | null;
  const [open, setOpen] = useState(Boolean(p));
  return p && open ? <InstallGuide initial={p} onClose={() => setOpen(false)} /> : null;
}

export function InstallPrompt() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("guia-instalar")) return <DevGuide />;
  return <InstallBanner />;
}

function InstallBanner() {
  const evt = useDeferred();
  const justInstalled = useInstalled();
  const [platform] = useState<Platform>(() => (typeof navigator === "undefined" ? "unsupported" : detect()));
  const [eligible] = useState(() => typeof window !== "undefined" && !isStandalone() && !isSnoozed() && platform !== "unsupported");
  const [waited, setWaited] = useState(false);
  const [closed, setClosed] = useState(false);
  const [guide, setGuide] = useState(false);

  useEffect(() => {
    if (!eligible) return;
    const t = setTimeout(() => setWaited(true), NATIVE_WAIT_MS);
    return () => clearTimeout(t);
  }, [eligible]);

  if (!eligible || closed || justInstalled) return null;
  // Chrome/Edge: esperamos un momento al evento nativo antes de dar instrucciones manuales.
  const nativeCapable = platform === "android" || platform === "desktop";
  if (!evt && nativeCapable && !waited) return null;
  // Escritorio sin evento: o ya está instalada o el navegador no lo permite; no insistimos.
  if (!evt && platform === "desktop") return null;

  const close = () => {
    snooze();
    setClosed(true);
  };
  const install = async () => {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    deferred = null;
    setGuide(false);
    if (outcome === "accepted") setClosed(true);
    else close();
  };
  const guidePlatform: GuidePlatform = platform === "ios-other" ? "ios" : platform === "unsupported" ? "desktop" : platform;

  return (
    <aside className="install-banner" role="region" aria-label="Recomendación: instalar la aplicación">
      <div className="container install-banner__in">
        <span className="install-banner__badge" aria-hidden>
          <Smartphone size={20} />
        </span>
        <div className="install-banner__text">
          <strong>Para una mejor experiencia, te recomendamos instalar SaludPlay</strong>
          <span>
            {evt ? "Se abre en pantalla completa, carga más rápido y puedes jugar sin conexión." : manualSteps(platform)}
          </span>
        </div>
        <div className="install-banner__actions">
          {evt ? (
            <Button size="sm" variant="primary" icon={<Download size={16} />} onClick={install}>
              Instalar
            </Button>
          ) : (
            <Button size="sm" variant="primary" icon={<ListOrdered size={16} />} onClick={() => setGuide(true)}>
              Ver pasos
            </Button>
          )}
          <Button size="sm" variant="ghost" iconOnly icon={<X size={16} />} onClick={close} aria-label="Ahora no" title="Ahora no" />
        </div>
      </div>
      {guide && <InstallGuide initial={guidePlatform} onClose={() => setGuide(false)} onInstall={evt ? install : undefined} />}
    </aside>
  );
}

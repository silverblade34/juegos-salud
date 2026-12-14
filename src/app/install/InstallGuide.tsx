import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download, EllipsisVertical, Ellipsis, Pause, Play, Plus, Share, X } from "lucide-react";
import { Modal } from "@/ui/Modal";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import "./install.css";

export type GuidePlatform = "ios" | "android" | "mac-safari" | "desktop" | "in-app";

const STEP_MS = 3200;

/* ─────────────────────────────────────────────── piezas de las escenas */

/** Dedo (táctil) o cursor (escritorio) que viaja al elemento marcado con .is-hit y lo pulsa */
function Pointer({ mouse }: { mouse?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const frame = el?.parentElement;
    if (!el || !frame) return;
    const measure = () => {
      const hit = frame.querySelector<HTMLElement>(".is-hit");
      if (!hit) return;
      const f = frame.getBoundingClientRect();
      const h = hit.getBoundingClientRect();
      // posición relativa al marco, sin contar su borde
      setAt({ x: h.left + h.width / 2 - f.left - frame.clientLeft, y: h.top + h.height / 2 - f.top - frame.clientTop });
    };
    measure();
    const t = setTimeout(measure, 320); // tras la animación de entrada de menús y hojas
    return () => clearTimeout(t);
  }, []);
  return (
    <span ref={ref} className={`ig-pointer ${mouse ? "is-mouse" : ""}`} style={at ? ({ "--x": `${at.x}px`, "--y": `${at.y}px` } as CSSProperties) : { visibility: "hidden" }} aria-hidden>
      <span className="ig-pointer__ripple" />
      {mouse ? (
        <svg viewBox="0 0 24 24" width="22" height="22">
          <path d="M5 3l14 8-6.2 1.6L10 19z" fill="#fff" stroke="#0b1220" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      ) : (
        <span className="ig-pointer__finger" />
      )}
    </span>
  );
}

const AppIcon = ({ size = 28, pop }: { size?: number; pop?: boolean }) => (
  <span className={`ig-appicon ${pop ? "is-pop" : ""}`} style={{ width: size, height: size }}>
    <img src="/icons/icon-192.png" alt="" width={size} height={size} />
  </span>
);

const FakePage = () => (
  <div className="ig-page" aria-hidden>
    <div className="ig-page__brand">
      <AppIcon size={14} /> <b>Salud</b>Play
    </div>
    <i style={{ width: "70%" }} />
    <i style={{ width: "52%" }} />
    <div className="ig-page__cards">
      <span />
      <span />
    </div>
  </div>
);

function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="ig-phone">
      <span className="ig-phone__notch" />
      {children}
    </div>
  );
}
function Desktop({ children }: { children: ReactNode }) {
  return <div className="ig-desktop">{children}</div>;
}

function Rows({ items, hit, top, left, right, width, className = "" }: { items: ReactNode[]; hit: number; top: number; left?: number; right?: number; width: number; className?: string }) {
  return (
    <div className={`ig-menu ${className}`} style={{ top: `${top}%`, left: left !== undefined ? `${left}%` : undefined, right: right !== undefined ? `${right}%` : undefined, width: `${width}%` }}>
      {items.map((t, i) => (
        <span key={i} className={i === hit ? "is-hit" : ""}>
          {t}
        </span>
      ))}
    </div>
  );
}

function HomeScreen({ dockOnly }: { dockOnly?: boolean }) {
  if (dockOnly)
    return (
      <div className="ig-dock">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="ig-dummy" />
        ))}
        <AppIcon size={26} pop />
      </div>
    );
  return (
    <div className="ig-home">
      {Array.from({ length: 11 }, (_, i) => (
        <span key={i} className="ig-dummy" />
      ))}
      <span className="ig-home__new">
        <AppIcon size={30} pop />
        <small>SaludPlay</small>
      </span>
    </div>
  );
}

/* ─────────────────────────────────────────────── pasos por plataforma */

interface Step {
  text: ReactNode;
  scene: ReactNode;
}

const B = ({ children }: { children: ReactNode }) => <b className="ig-b">{children}</b>;

function iosBar(hit?: boolean) {
  return (
    <>
      <div className="ig-ios-url">juegos-salud.vercel.app</div>
      <div className="ig-ios-bar">
        <ChevronLeft size={12} />
        <ChevronRight size={12} />
        <span className={hit ? "is-hit" : ""}>
          <Share size={12} />
        </span>
        <span className="ig-glyph">▢</span>
        <span className="ig-glyph">⧉</span>
      </div>
    </>
  );
}

function stepsFor(p: GuidePlatform): Step[] {
  switch (p) {
    case "ios":
      return [
        {
          text: (
            <>
              Toca el botón <B><Share size={13} /> Compartir</B> en la barra de Safari.
            </>
          ),
          scene: (
            <Phone>
              <FakePage />
              {iosBar(true)}
              <Pointer />
            </Phone>
          )
        },
        {
          text: (
            <>
              Desliza hacia abajo y elige <B><Plus size={13} /> Agregar a inicio</B>.
            </>
          ),
          scene: (
            <Phone>
              <FakePage />
              {iosBar()}
              <div className="ig-sheet">
                <div className="ig-sheet__head">
                  <AppIcon size={18} /> SaludPlay
                </div>
              </div>
              <Rows className="ig-menu--ios" top={50} left={6} width={88} hit={3} items={["Copiar", "Agregar a lista de lectura", "Agregar a favoritos", "Agregar a inicio", "Buscar en la página"]} />
              <Pointer />
            </Phone>
          )
        },
        {
          text: (
            <>
              Toca <B>Agregar</B> arriba a la derecha.
            </>
          ),
          scene: (
            <Phone>
              <div className="ig-ios-add">
                <div className="ig-ios-add__head">
                  <span>Cancelar</span>
                  <b>Agregar a inicio</b>
                  <span className="is-hit">Agregar</span>
                </div>
                <div className="ig-ios-add__body">
                  <AppIcon size={34} />
                  <span>SaludPlay</span>
                </div>
              </div>
              <Pointer />
            </Phone>
          )
        },
        {
          text: <>¡Listo! Abre SaludPlay desde tu pantalla de inicio, como cualquier app.</>,
          scene: (
            <Phone>
              <HomeScreen />
            </Phone>
          )
        }
      ];
    case "android":
      return [
        {
          text: (
            <>
              Toca el menú <B><EllipsisVertical size={13} /></B> arriba a la derecha de Chrome.
            </>
          ),
          scene: (
            <Phone>
              <div className="ig-and-bar">
                <span>juegos-salud.vercel.app</span>
                <span className="is-hit">
                  <EllipsisVertical size={12} />
                </span>
              </div>
              <FakePage />
              <Pointer />
            </Phone>
          )
        },
        {
          text: (
            <>
              Elige <B>Instalar app</B> (o <B>Agregar a la pantalla principal</B>).
            </>
          ),
          scene: (
            <Phone>
              <div className="ig-and-bar">
                <span>juegos-salud.vercel.app</span>
                <EllipsisVertical size={12} />
              </div>
              <FakePage />
              <Rows top={6} right={4} width={66} hit={4} items={["Nueva pestaña", "Historial", "Descargas", "Compartir…", "Instalar app", "Configuración"]} />
              <Pointer />
            </Phone>
          )
        },
        {
          text: (
            <>
              Confirma tocando <B>Instalar</B>.
            </>
          ),
          scene: (
            <Phone>
              <FakePage />
              <div className="ig-dialog" style={{ top: "34%" }}>
                <AppIcon size={30} />
                <b>¿Instalar app?</b>
                <small>SaludPlay</small>
                <div className="ig-dialog__btns">
                  <span>Cancelar</span>
                  <span className="is-primary is-hit">Instalar</span>
                </div>
              </div>
              <Pointer />
            </Phone>
          )
        },
        {
          text: <>¡Listo! SaludPlay aparece en tu pantalla principal y en el cajón de apps.</>,
          scene: (
            <Phone>
              <HomeScreen />
            </Phone>
          )
        }
      ];
    case "mac-safari":
      return [
        {
          text: (
            <>
              Haz clic en <B><Share size={13} /> Compartir</B>, arriba a la derecha de Safari.
            </>
          ),
          scene: (
            <Desktop>
              <MacBar hit />
              <FakePage />
              <Pointer mouse />
            </Desktop>
          )
        },
        {
          text: (
            <>
              Elige <B>Añadir al Dock</B> (también está en <B>Archivo → Añadir al Dock</B>).
            </>
          ),
          scene: (
            <Desktop>
              <MacBar />
              <FakePage />
              <Rows className="ig-menu--compact" top={14} right={3} width={42} hit={5} items={["Enviar por correo", "Mensajes", "Notas", "Añadir a la lista de lectura", "Añadir a marcadores", "Añadir al Dock"]} />
              <Pointer mouse />
            </Desktop>
          )
        },
        {
          text: (
            <>
              Haz clic en <B>Añadir</B>.
            </>
          ),
          scene: (
            <Desktop>
              <MacBar />
              <FakePage />
              <div className="ig-dialog ig-dialog--desk" style={{ top: "26%" }}>
                <AppIcon size={26} />
                <b>Añadir al Dock</b>
                <small>SaludPlay</small>
                <div className="ig-dialog__btns">
                  <span>Cancelar</span>
                  <span className="is-primary is-hit">Añadir</span>
                </div>
              </div>
              <Pointer mouse />
            </Desktop>
          )
        },
        {
          text: <>¡Listo! Ábrela desde el Dock o el Launchpad, en su propia ventana.</>,
          scene: (
            <Desktop>
              <div className="ig-wall" />
              <HomeScreen dockOnly />
            </Desktop>
          )
        }
      ];
    case "desktop":
      return [
        {
          text: (
            <>
              Haz clic en el ícono <B><Download size={13} /> Instalar</B> al final de la barra de direcciones.
            </>
          ),
          scene: (
            <Desktop>
              <ChromeBar hit />
              <FakePage />
              <Pointer mouse />
            </Desktop>
          )
        },
        {
          text: (
            <>
              Confirma con <B>Instalar</B>.
            </>
          ),
          scene: (
            <Desktop>
              <ChromeBar />
              <FakePage />
              <div className="ig-dialog ig-dialog--desk ig-dialog--anchor">
                <b>¿Instalar app?</b>
                <small>
                  <AppIcon size={14} /> SaludPlay
                </small>
                <div className="ig-dialog__btns">
                  <span className="is-primary is-hit">Instalar</span>
                  <span>Cancelar</span>
                </div>
              </div>
              <Pointer mouse />
            </Desktop>
          )
        },
        {
          text: <>¡Listo! SaludPlay se abre en su propia ventana y queda en tu escritorio y menú de apps.</>,
          scene: (
            <Desktop>
              <div className="ig-appwin">
                <span>
                  <AppIcon size={12} /> SaludPlay
                </span>
              </div>
              <FakePage />
            </Desktop>
          )
        }
      ];
    case "in-app":
      return [
        {
          text: (
            <>
              Toca el menú <B><Ellipsis size={13} /></B> arriba a la derecha.
            </>
          ),
          scene: (
            <Phone>
              <div className="ig-and-bar">
                <X size={12} />
                <span>juegos-salud.vercel.app</span>
                <span className="is-hit">
                  <Ellipsis size={12} />
                </span>
              </div>
              <FakePage />
              <Pointer />
            </Phone>
          )
        },
        {
          text: (
            <>
              Elige <B>Abrir en el navegador</B> (Chrome o Safari).
            </>
          ),
          scene: (
            <Phone>
              <div className="ig-and-bar">
                <X size={12} />
                <span>juegos-salud.vercel.app</span>
                <Ellipsis size={12} />
              </div>
              <FakePage />
              <Rows top={6} right={4} width={70} hit={2} items={["Copiar enlace", "Compartir…", "Abrir en el navegador", "Reportar"]} />
              <Pointer />
            </Phone>
          )
        },
        {
          text: <>En el navegador verás este mismo aviso: toca “Ver pasos” y sigue las instrucciones para instalarla.</>,
          scene: (
            <Phone>
              <div className="ig-and-bar">
                <span>juegos-salud.vercel.app</span>
                <EllipsisVertical size={12} />
              </div>
              <div className="ig-minibanner">
                <AppIcon size={14} /> Instala SaludPlay <span>Ver pasos</span>
              </div>
              <FakePage />
            </Phone>
          )
        }
      ];
  }
}

function MacBar({ hit }: { hit?: boolean }) {
  return (
    <div className="ig-desk-bar">
      <span className="ig-lights">
        <i />
        <i />
        <i />
      </span>
      <span className="ig-desk-url">juegos-salud.vercel.app</span>
      <span className={`ig-desk-ico ${hit ? "is-hit" : ""}`}>
        <Share size={11} />
      </span>
      <span className="ig-desk-ico">
        <Plus size={11} />
      </span>
    </div>
  );
}
function ChromeBar({ hit }: { hit?: boolean }) {
  return (
    <div className="ig-desk-bar">
      <span className="ig-lights">
        <i />
        <i />
        <i />
      </span>
      <span className="ig-desk-url ig-desk-url--wide">
        juegos-salud.vercel.app
        <span className={`ig-desk-ico ${hit ? "is-hit" : ""}`}>
          <Download size={10} />
        </span>
      </span>
      <span className="ig-desk-ico">
        <EllipsisVertical size={11} />
      </span>
    </div>
  );
}

/* ─────────────────────────────────────────────── modal */

const TABS: { value: GuidePlatform; label: string }[] = [
  { value: "ios", label: "iPhone" },
  { value: "android", label: "Android" },
  { value: "mac-safari", label: "Mac" },
  { value: "desktop", label: "PC" }
];

export function InstallGuide({ initial, onClose, onInstall }: { initial: GuidePlatform; onClose: () => void; onInstall?: () => void }) {
  const [platform, setPlatform] = useState<GuidePlatform>(initial);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const steps = stepsFor(platform);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % steps.length), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, steps.length]);

  const go = (i: number) => {
    setStep((i + steps.length) % steps.length);
    setPlaying(false);
  };
  const pick = (p: GuidePlatform) => {
    setPlatform(p);
    setStep(0);
    setPlaying(true);
  };

  return (
    <Modal onClose={onClose}>
      <div className="ig">
        <div className="ig__head">
          <div>
            <h2>Instala SaludPlay</h2>
            <p className="muted">Pantalla completa, carga más rápida y juego sin conexión.</p>
          </div>
          <Button size="sm" variant="ghost" iconOnly icon={<X size={18} />} onClick={onClose} aria-label="Cerrar" />
        </div>

        {platform !== "in-app" && <Segmented label="Dispositivo" value={platform} options={TABS} onChange={pick} />}

        <div className="ig__stage" key={`${platform}-${step}`} style={{ "--dur": `${STEP_MS}ms` } as CSSProperties}>
          {steps[step].scene}
        </div>

        <div className="ig__controls">
          <Button size="sm" variant="ghost" iconOnly icon={<ChevronLeft size={18} />} onClick={() => go(step - 1)} aria-label="Paso anterior" />
          <div className="ig__dots" role="tablist" aria-label="Pasos">
            {steps.map((_, i) => (
              <button key={i} role="tab" aria-selected={i === step} aria-label={`Paso ${i + 1}`} onClick={() => go(i)} />
            ))}
          </div>
          <Button size="sm" variant="ghost" iconOnly icon={playing ? <Pause size={16} /> : <Play size={16} />} onClick={() => setPlaying((v) => !v)} aria-label={playing ? "Pausar animación" : "Reproducir animación"} />
          <Button size="sm" variant="ghost" iconOnly icon={<ChevronRight size={18} />} onClick={() => go(step + 1)} aria-label="Paso siguiente" />
        </div>

        <ol className="ig__steps">
          {steps.map((s, i) => (
            <li key={i} className={i === step ? "is-current" : ""} onClick={() => go(i)}>
              <span className="ig__num">{i + 1}</span>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>

        {onInstall && (
          <Button variant="primary" block icon={<Download size={18} />} onClick={onInstall}>
            Instalar ahora
          </Button>
        )}
      </div>
    </Modal>
  );
}

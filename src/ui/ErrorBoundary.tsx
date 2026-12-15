import { Component, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "./Button";
import { Mascot } from "./mascot/Mascot";

/**
 * Evita la pantalla en blanco si un juego falla al dibujarse: muestra un aviso y
 * permite reintentar (vuelve a montar el juego con el último estado de la sala).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; tries: number }> {
  state = { error: null as Error | null, tries: 0 };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[juego] error de render", error);
  }

  render() {
    if (!this.state.error) return <div key={this.state.tries} style={{ display: "contents" }}>{this.props.children}</div>;
    return (
      <div className="container" style={{ padding: "80px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
        <Mascot mood="think" size={110} title="" />
        <h2 style={{ margin: 0 }}>Algo se desconectó</h2>
        <p className="muted" style={{ margin: 0 }}>Vuelve a entrar a la partida; tu sala sigue abierta.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Button variant="primary" icon={<RefreshCw size={16} />} onClick={() => this.setState((s) => ({ error: null, tries: s.tries + 1 }))}>
            Reintentar
          </Button>
          <Button onClick={() => window.location.reload()}>Recargar</Button>
        </div>
      </div>
    );
  }
}

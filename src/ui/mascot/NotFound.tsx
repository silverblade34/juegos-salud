import { Link } from "react-router-dom";
import { Mascot } from "./Mascot";
import "./loader.css";

/** Página no encontrada / juego inexistente, con Pulsito confundido */
export function NotFound({ title = "Uy, esta página se fue de alta", text = "No encontramos lo que buscabas. Volvamos a los juegos." }: { title?: string; text?: string }) {
  return (
    <div className="not-found">
      <Mascot mood="think" size={130} />
      <h1>{title}</h1>
      <p className="muted">{text}</p>
      <Link to="/" className="btn btn--primary btn--lg">
        Ir a los juegos
      </Link>
    </div>
  );
}

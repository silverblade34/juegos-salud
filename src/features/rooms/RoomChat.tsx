import { useEffect, useRef, useState } from "react";
import { MessageSquare, Send, X } from "lucide-react";
import { CHAT_MAX_LEN, type RoomClient } from "@/core/rooms/roomClient";
import type { ChatMessage } from "@/core/rooms/types";
import { Character } from "@/games/medipolis/Character";
import "./chat.css";

const TOAST_MS = 4500;
const QUICK = ["👏 ¡Bien!", "😅 Uy", "⏳ Un momento", "🔥 ¡Vamos!", "😂"];

/** Chat chiquito de la sala: los mensajes del rival llegan como toast y se pueden
 *  responder desde un panel que se abre con el botón flotante. */
export function RoomChat({ client }: { client: RoomClient }) {
  const me = client.me.id;
  const [log, setLog] = useState<ChatMessage[]>(() => client.chatLog());
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const openRef = useRef(open);
  openRef.current = open;
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      client.onChat((m) => {
        setLog(client.chatLog());
        if (m.from === me || openRef.current) return;
        setUnread((n) => n + 1);
        setToasts((t) => [...t, m].slice(-3));
        window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== m.id)), TOAST_MS);
      }),
    [client, me]
  );

  useEffect(() => {
    if (!open) return;
    setUnread(0);
    setToasts([]);
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [open, log]);

  const send = (value: string) => {
    client.sendChat(value);
    setText("");
  };

  return (
    <div className="rchat">
      {!open && toasts.length > 0 && (
        <div className="rchat__toasts" aria-live="polite">
          {toasts.map((m) => (
            <button key={m.id} type="button" className="rchat__toast" onClick={() => setOpen(true)}>
              <Character char={m.char ?? 0} className="rchat__ava" />
              <span>
                <b>{m.name.split("#")[0]}</b> {m.text}
              </span>
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="rchat__panel" role="dialog" aria-label="Chat de la sala">
          <div className="rchat__head">
            <strong>Chat</strong>
            <button type="button" className="rchat__x" onClick={() => setOpen(false)} aria-label="Cerrar chat">
              <X size={16} />
            </button>
          </div>
          <div className="rchat__list" ref={listRef}>
            {log.length === 0 && <p className="rchat__empty">Aún no hay mensajes.</p>}
            {log.map((m) => (
              <div key={m.id} className={`rchat__msg ${m.from === me ? "is-me" : ""}`}>
                {m.from !== me && <small>{m.name.split("#")[0]}</small>}
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          <div className="rchat__quick">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => send(q)}>
                {q}
              </button>
            ))}
          </div>
          <form
            className="rchat__form"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={CHAT_MAX_LEN} placeholder="Escribe un mensaje" aria-label="Mensaje" />
            <button type="submit" disabled={!text.trim()} aria-label="Enviar">
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      <button type="button" className="rchat__fab" onClick={() => setOpen((o) => !o)} aria-label={open ? "Cerrar chat" : "Abrir chat"}>
        {open ? <X size={18} /> : <MessageSquare size={18} />}
        {!open && unread > 0 && <i className="rchat__badge">{unread > 9 ? "9+" : unread}</i>}
      </button>
    </div>
  );
}

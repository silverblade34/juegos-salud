import "./ui.css";

/** Lista de alternativas A/B/C/D con estados de correcto/incorrecto */
export function OptionList({ options, chosen, correct, onChoose, disabled }: { options: string[]; chosen: number | null; correct: number | null; onChoose: (i: number) => void; disabled?: boolean }) {
  const revealed = chosen !== null && correct !== null;
  return (
    <div className="stack" style={{ ["--gap" as string]: "8px" }}>
      {options.map((o, i) => {
        const cls = ["option", revealed && i === correct && "is-correct", revealed && i === chosen && i !== correct && "is-wrong"].filter(Boolean).join(" ");
        return (
          <button key={i} className={cls} disabled={disabled || revealed} onClick={() => onChoose(i)}>
            <span className="option__key">{String.fromCharCode(65 + i)}</span>
            <span>{o}</span>
          </button>
        );
      })}
    </div>
  );
}

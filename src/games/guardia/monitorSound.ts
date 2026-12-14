import { audioContext } from "@/core/audio/sfx";

/**
 * Sonido del monitor de signos vitales, sintetizado con Web Audio:
 * - un "bip" por latido cuyo tono baja con la saturación (como un oxímetro real);
 * - alarma de prioridad media (3 pulsos) si algún signo está fuera de rango;
 * - alarma de prioridad alta (patrón 3 + 2 rápido) si el paciente está crítico.
 */
export type AlarmLevel = "none" | "medium" | "high";

const KEY = "saludplay.guardia.monitorSound";
export const monitorSoundEnabled = () => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};
export const setMonitorSoundEnabled = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* sin almacenamiento */
  }
};

function beep(ac: AudioContext, at: number, freq: number, dur: number, vol: number, type: OscillatorType = "sine") {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.setValueAtTime(vol, at + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(ac.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Tono del oxímetro: ~880 Hz al 100 % y baja casi un semitono por cada punto de saturación */
const pulseFreq = (spo2: number) => 880 * Math.pow(2, (Math.max(60, Math.min(100, spo2)) - 100) * 0.07);

export class MonitorSound {
  private hr = 80;
  private spo2 = 98;
  private alarm: AlarmLevel = "none";
  private beatTimer: number | null = null;
  private alarmTimer: number | null = null;
  private running = false;

  update(v: { hr: number; spo2: number; alarm: AlarmLevel }) {
    const changed = v.alarm !== this.alarm;
    this.hr = v.hr;
    this.spo2 = v.spo2;
    this.alarm = v.alarm;
    if (this.running && changed) this.scheduleAlarm(true);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.scheduleBeat();
    this.scheduleAlarm(true);
  }

  stop() {
    this.running = false;
    if (this.beatTimer) clearTimeout(this.beatTimer);
    if (this.alarmTimer) clearTimeout(this.alarmTimer);
    this.beatTimer = this.alarmTimer = null;
  }

  private scheduleBeat = () => {
    if (!this.running) return;
    const ac = audioContext();
    if (ac) beep(ac, ac.currentTime + 0.01, pulseFreq(this.spo2), 0.09, 0.05, "triangle");
    const period = 60000 / Math.max(20, Math.min(220, this.hr));
    this.beatTimer = window.setTimeout(this.scheduleBeat, period);
  };

  private scheduleAlarm(immediate = false) {
    if (this.alarmTimer) clearTimeout(this.alarmTimer);
    this.alarmTimer = null;
    if (!this.running || this.alarm === "none") return;
    const play = () => {
      if (!this.running || this.alarm === "none") return;
      const ac = audioContext();
      if (ac) {
        const t0 = ac.currentTime + 0.05;
        if (this.alarm === "high") {
          // prioridad alta: 3 pulsos rápidos, pausa, 2 pulsos (tono agudo)
          [0, 0.14, 0.28, 0.6, 0.74].forEach((dt) => beep(ac, t0 + dt, 988, 0.11, 0.045, "square"));
        } else {
          // prioridad media: 3 pulsos más lentos y graves
          [0, 0.22, 0.44].forEach((dt, i) => beep(ac, t0 + dt, [523, 659, 784][i], 0.16, 0.04, "square"));
        }
      }
      this.alarmTimer = window.setTimeout(play, this.alarm === "high" ? 3200 : 7000);
    };
    this.alarmTimer = window.setTimeout(play, immediate ? 400 : 0);
  }
}

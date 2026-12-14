export const SETUP_KEY = "saludplay.osteo.setup.v1";
export const SRS_KEY = "saludplay.osteo.srs.v1";
export const DAYS_KEY = "saludplay.osteo.days.v1";

export const loadJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
export const saveJson = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));

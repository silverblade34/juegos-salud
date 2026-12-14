import { create } from "zustand";

/** Abre el acceso con Google desde cualquier parte (lo muestra AppShell) */
export const useLoginPrompt = create<{ open: boolean; reason?: string }>(() => ({ open: false }));
export const openLogin = (reason?: string) => useLoginPrompt.setState({ open: true, reason });
export const closeLogin = () => useLoginPrompt.setState({ open: false, reason: undefined });

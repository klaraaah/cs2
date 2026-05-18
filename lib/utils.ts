import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Formátování čísla jako měna CZK/USD
export function formatCurrency(value: number, currency = "$"): string {
  return `${currency}${value.toLocaleString("cs-CZ")}`;
}

// Formátování doby kola
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Formátování procent
export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

// Zkrácení textu
export function truncate(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

// Formátování data do češtiny
export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString("cs-CZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Formátování datetime do češtiny
export function formatDateTime(date: string | Date): string {
  return new Date(date).toLocaleString("cs-CZ", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Mapové zkratky pro UI
export function getMapDisplayName(mapId: string): string {
  const names: Record<string, string> = {
    de_mirage: "Mirage",
    de_inferno: "Inferno",
    de_ancient: "Ancient",
    de_nuke: "Nuke",
    de_dust2: "Dust II",
    de_overpass: "Overpass",
    de_vertigo: "Vertigo",
    de_anubis: "Anubis",
  };
  return names[mapId] ?? mapId.replace("de_", "").replace(/^\w/, (c) => c.toUpperCase());
}

// Český překlad stavu dema (nový pipeline + zpětná kompatibilita)
export function getDemoStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    // Nový pipeline
    UPLOADED:   "Nahráno",
    QUEUED:     "Ve frontě",
    PARSING:    "Parsování",
    ANALYZING:  "Analýza",
    DONE:       "Hotovo",
    ERROR:      "Chyba",
    // Deprecated – zpětná kompatibilita
    PENDING:    "Čeká",
    PROCESSING: "Zpracovává se",
  };
  return labels[status] ?? status;
}

// Je demo ve stavu aktivního zpracování?
export function isDemoProcessing(status: string): boolean {
  return ["UPLOADED", "QUEUED", "PARSING", "ANALYZING", "PENDING", "PROCESSING"].includes(status);
}

// Je demo hotové?
export function isDemoDone(status: string): boolean {
  return status === "DONE";
}

// Je demo v chybovém stavu?
export function isDemoFailed(status: string): boolean {
  return status === "ERROR";
}

// Český překlad role
export function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    OWNER: "Vlastník",
    COACH: "Kouč",
    ANALYST: "Analytik",
    IGL: "IGL",
    PLAYER: "Hráč",
    VIEWER: "Pozorovatel",
  };
  return labels[role] ?? role;
}

// Český překlad typu zápasu
export function getMatchTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    SCRIM: "Scrim",
    OFFICIAL: "Oficální zápas",
    PRAXI: "Trénink",
  };
  return labels[type] ?? type;
}

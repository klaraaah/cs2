/**
 * Definice mapových zón pro CS2 mapy.
 * Souřadnice jsou normalizovány do rozsahu 0–1000 pro UI rendering.
 * V produkci nahradit přesnými CS2 world-space souřadnicemi.
 */

export interface MapZone {
  id: string;
  name: string;       // Zobrazované jméno
  shortName: string;  // Zkratka
  color: string;      // Tailwind / hex barva
  // Obdélník zóny (normalizované souřadnice 0–1000)
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapDefinition {
  id: string;
  displayName: string;
  // Rozsah souřadnic pro normalizaci (world-space min/max)
  worldBounds: { xMin: number; xMax: number; yMin: number; yMax: number };
  zones: MapZone[];
  // Výchozí taktické strany
  ctSpawnZone: string;
  tSpawnZone: string;
}

// ─── de_mirage ─────────────────────────────────────────────
const MIRAGE: MapDefinition = {
  id: "de_mirage",
  displayName: "Mirage",
  worldBounds: { xMin: -3230, xMax: 1080, yMin: -2820, yMax: 1930 },
  ctSpawnZone: "ct_spawn",
  tSpawnZone: "t_spawn",
  zones: [
    { id: "a_site",    name: "A site",      shortName: "A",     color: "#ef4444", x: 620, y: 80,  width: 200, height: 200 },
    { id: "b_site",    name: "B site",      shortName: "B",     color: "#3b82f6", x: 80,  y: 300, width: 200, height: 200 },
    { id: "mid",       name: "Mid",         shortName: "Mid",   color: "#f59e0b", x: 380, y: 300, width: 200, height: 200 },
    { id: "a_ramp",    name: "A Ramp",      shortName: "Ramp",  color: "#f87171", x: 580, y: 280, width: 120, height: 120 },
    { id: "a_palace",  name: "A Palace",    shortName: "Pal.",  color: "#fca5a5", x: 730, y: 280, width: 100, height: 100 },
    { id: "b_apart",   name: "B Appartement", shortName: "Apt.", color: "#93c5fd", x: 80, y: 80, width: 200, height: 200 },
    { id: "b_short",   name: "B Short",     shortName: "B.S",   color: "#60a5fa", x: 200, y: 280, width: 160, height: 100 },
    { id: "ct_spawn",  name: "CT Spawn",    shortName: "CT",    color: "#6ee7b7", x: 620, y: 500, width: 180, height: 180 },
    { id: "t_spawn",   name: "T Spawn",     shortName: "T",     color: "#fcd34d", x: 600, y: 650, width: 200, height: 200 },
    { id: "mid_window","name": "Window",    shortName: "Win.",  color: "#d97706", x: 450, y: 200, width: 80,  height: 80  },
    { id: "top_mid",   name: "Top Mid",     shortName: "TM",    color: "#fbbf24", x: 380, y: 180, width: 140, height: 80  },
  ],
};

// ─── de_inferno ────────────────────────────────────────────
const INFERNO: MapDefinition = {
  id: "de_inferno",
  displayName: "Inferno",
  worldBounds: { xMin: -2600, xMax: 2400, yMin: -2400, yMax: 3200 },
  ctSpawnZone: "ct_spawn",
  tSpawnZone: "t_spawn",
  zones: [
    { id: "a_site",    name: "A site",      shortName: "A",      color: "#ef4444", x: 600, y: 80,  width: 200, height: 200 },
    { id: "b_site",    name: "B site",      shortName: "B",      color: "#3b82f6", x: 80,  y: 400, width: 200, height: 200 },
    { id: "mid",       name: "Mid (Banana)", shortName: "Ban.",  color: "#f59e0b", x: 300, y: 400, width: 200, height: 200 },
    { id: "a_short",   name: "A Short",     shortName: "A.S",    color: "#f87171", x: 580, y: 300, width: 140, height: 100 },
    { id: "a_library", name: "Library",     shortName: "Lib.",   color: "#fca5a5", x: 720, y: 300, width: 100, height: 100 },
    { id: "banana",    name: "Banana",      shortName: "Ban.",   color: "#fcd34d", x: 200, y: 400, width: 120, height: 220 },
    { id: "ct_spawn",  name: "CT Spawn",    shortName: "CT",     color: "#6ee7b7", x: 580, y: 500, width: 200, height: 180 },
    { id: "t_spawn",   name: "T Spawn",     shortName: "T",      color: "#fde68a", x: 350, y: 650, width: 200, height: 180 },
    { id: "arch",      name: "Arch",        shortName: "Arch",   color: "#d97706", x: 360, y: 200, width: 100, height: 100 },
    { id: "dark",      name: "Dark",        shortName: "Dark",   color: "#6b7280", x: 200, y: 280, width: 100, height: 120 },
  ],
};

// ─── de_ancient ────────────────────────────────────────────
const ANCIENT: MapDefinition = {
  id: "de_ancient",
  displayName: "Ancient",
  worldBounds: { xMin: -2953, xMax: 2170, yMin: -2377, yMax: 3564 },
  ctSpawnZone: "ct_spawn",
  tSpawnZone: "t_spawn",
  zones: [
    { id: "a_site",    name: "A site",      shortName: "A",      color: "#ef4444", x: 600, y: 80,  width: 200, height: 200 },
    { id: "b_site",    name: "B site",      shortName: "B",      color: "#3b82f6", x: 80,  y: 350, width: 200, height: 200 },
    { id: "mid",       name: "Mid",         shortName: "Mid",    color: "#f59e0b", x: 380, y: 300, width: 200, height: 200 },
    { id: "a_main",    name: "A Main",      shortName: "A.M",    color: "#f87171", x: 600, y: 300, width: 160, height: 100 },
    { id: "a_short",   name: "A Short",     shortName: "A.S",    color: "#fca5a5", x: 750, y: 200, width: 100, height: 100 },
    { id: "b_main",    name: "B Main",      shortName: "B.M",    color: "#93c5fd", x: 80,  y: 550, width: 160, height: 100 },
    { id: "connector", name: "Connector",   shortName: "Con.",   color: "#a78bfa", x: 280, y: 200, width: 100, height: 120 },
    { id: "ct_spawn",  name: "CT Spawn",    shortName: "CT",     color: "#6ee7b7", x: 580, y: 500, width: 200, height: 180 },
    { id: "t_spawn",   name: "T Spawn",     shortName: "T",      color: "#fde68a", x: 380, y: 650, width: 200, height: 180 },
    { id: "donut",     name: "Donut",       shortName: "Don.",   color: "#d97706", x: 380, y: 150, width: 100, height: 100 },
  ],
};

// ─── Registr map ─────────────────────────────────────────────
export const MAP_DEFINITIONS: Record<string, MapDefinition> = {
  de_mirage: MIRAGE,
  de_inferno: INFERNO,
  de_ancient: ANCIENT,
};

// ─── Normalizace souřadnic CS2 → UI ──────────────────────────
export function normalizeCoord(
  worldX: number,
  worldY: number,
  mapId: string,
  canvasSize = 800
): { x: number; y: number } {
  const def = MAP_DEFINITIONS[mapId];
  if (!def) return { x: 0, y: 0 };

  const { xMin, xMax, yMin, yMax } = def.worldBounds;
  const nx = ((worldX - xMin) / (xMax - xMin)) * canvasSize;
  const ny = canvasSize - ((worldY - yMin) / (yMax - yMin)) * canvasSize; // Y osa je invertovaná
  return { x: Math.round(nx), y: Math.round(ny) };
}

// ─── Výpočet kontroly zón ─────────────────────────────────────
export interface ZoneControl {
  zoneId: string;
  zoneName: string;
  ctPercent: number;  // 0–100
  tPercent: number;   // 0–100
  dominant: "ct" | "t" | "contested";
}

export function calcZoneControl(
  positions: Array<{ steamId: string; x: number; y: number; alive: boolean }>,
  mapId: string,
  ctSteamIds: string[]
): ZoneControl[] {
  const def = MAP_DEFINITIONS[mapId];
  if (!def) return [];

  const CANVAS = 1000;
  const { xMin, xMax, yMin, yMax } = def.worldBounds;

  function toCanvas(wx: number, wy: number): { x: number; y: number } {
    return {
      x: ((wx - xMin) / (xMax - xMin)) * CANVAS,
      y: CANVAS - ((wy - yMin) / (yMax - yMin)) * CANVAS,
    };
  }

  function inZone(cx: number, cy: number, zone: MapZone): boolean {
    return (
      cx >= zone.x &&
      cx <= zone.x + zone.width &&
      cy >= zone.y &&
      cy <= zone.y + zone.height
    );
  }

  return def.zones.map((zone) => {
    let ctCount = 0;
    let tCount  = 0;

    for (const pos of positions) {
      if (!pos.alive) continue;
      const { x, y } = toCanvas(pos.x, pos.y);
      if (inZone(x, y, zone)) {
        if (ctSteamIds.includes(pos.steamId)) ctCount++;
        else tCount++;
      }
    }

    const total = ctCount + tCount;
    const ctPercent = total > 0 ? Math.round((ctCount / total) * 100) : 50;
    const tPercent  = 100 - ctPercent;
    const dominant: "ct" | "t" | "contested" =
      ctPercent > 65 ? "ct" : tPercent > 65 ? "t" : "contested";

    return { zoneId: zone.id, zoneName: zone.name, ctPercent, tPercent, dominant };
  });
}

/**
 * Coach Report generátor – vytváří strukturovaná data pro PDF/HTML export.
 * V produkci doplnit Puppeteer (headless Chromium → PDF).
 */

import { analyzeEconomy, BUY_TYPE_LABELS } from "@/lib/economy/economy-module";
import { MAP_DEFINITIONS } from "@/lib/mapzones/zones";

export interface ReportData {
  meta: ReportMeta;
  matchSummary: MatchSummary;
  economySummary: EconomySummarySection;
  roundAnalysis: RoundAnalysisSection;
  keyMoments: KeyMoment[];
  coachNotes: string[];
  mapControl: MapControlSection;
  recommendations: Recommendation[];
}

export interface ReportMeta {
  generatedAt: string;
  mapName: string;
  mapDisplayName: string;
  teamName: string;
  opponentName: string;
  matchType: string;
  playedAt: string | null;
}

export interface MatchSummary {
  scoreCt: number;
  scoreT: number;
  totalRounds: number;
  ctWinRate: number;
  tWinRate: number;
  averageRoundDuration: number;
  bombPlantRate: number;
  bombDefuseRate: number;
}

export interface EconomySummarySection {
  ctAvgEquip: number;
  tAvgEquip: number;
  ctEcoRounds: number;
  tEcoRounds: number;
  ctEcoWinRate: string;
  tEcoWinRate: string;
  criticalLosses: number[];
  chartData: Array<{
    kolo: number;
    "CT Ekonomika": number;
    "T Ekonomika": number;
  }>;
}

export interface RoundAnalysisSection {
  tagDistribution: Array<{ tag: string; label: string; count: number; color: string }>;
  problematicRounds: Array<{
    roundNumber: number;
    tag: string;
    detail: string;
    side: string;
  }>;
}

export interface KeyMoment {
  roundNumber: number;
  type: "clutch" | "eco_win" | "critical_loss" | "lost_advantage";
  description: string;
  impact: "positive" | "negative";
}

export interface MapControlSection {
  mapId: string;
  mapName: string;
  zones: Array<{
    name: string;
    ctPercent: number;
    tPercent: number;
    dominant: string;
  }>;
}

export interface Recommendation {
  priority: "high" | "medium" | "low";
  category: "economy" | "utility" | "rotations" | "teamplay" | "general";
  title: string;
  description: string;
}

// ─── Tagy s českými popisy a barvami ─────────────────────────
const TAG_META: Record<string, { label: string; color: string }> = {
  PISTOL_WIN:              { label: "Pistol výhra",           color: "#8b5cf6" },
  PISTOL_LOSS:             { label: "Pistol prohra",          color: "#7c3aed" },
  ECO_WIN:                 { label: "Eko překvapení",         color: "#22c55e" },
  ECO_LOSS:                { label: "Eko prohra",             color: "#ef4444" },
  FORCE_BUY_WIN:           { label: "Force buy výhra",        color: "#84cc16" },
  FORCE_BUY_LOSS:          { label: "Force buy prohra",       color: "#f97316" },
  FULL_BUY_WIN:            { label: "Full buy výhra",         color: "#10b981" },
  FULL_BUY_LOSS:           { label: "Full buy prohra",        color: "#dc2626" },
  SAVE:                    { label: "Save",                   color: "#6b7280" },
  OVERTIME_PISTOL:         { label: "OT pistol",             color: "#a78bfa" },
  LOST_5V3:                { label: "Ztracená výhoda 5v3",   color: "#b91c1c" },
  LATE_ROTATION:           { label: "Pozdní rotace",         color: "#ea580c" },
  FAILED_RETAKE:           { label: "Selhání retake",        color: "#ca8a04" },
  NO_TRADE:                { label: "Bez výměny",            color: "#854d0e" },
  LOW_UTILITY_USAGE:       { label: "Málo utility",          color: "#78716c" },
  OPENING_DEATH_UNTRADED:  { label: "Opening bez výměny",    color: "#9a3412" },
};

const MATCH_TYPE_LABELS: Record<string, string> = {
  SCRIM: "Scrim",
  OFFICIAL: "Oficiální zápas",
  PRAXI: "Trénink",
};

// ─── Hlavní funkce generátoru ─────────────────────────────────
export function generateReport(data: {
  match: {
    mapName: string;
    teamCtName: string;
    teamTName: string;
    scoreCt: number;
    scoreT: number;
    playedAt: Date | null;
  };
  demo: { matchType: string };
  teamName: string;
  rounds: Array<{
    roundNumber: number;
    winnerSide: string;
    endReason: string;
    durationSec: number;
    ctEconomy: number;
    tEconomy: number;
    ctCash: number;
    tCash: number;
    autoTag: string | null;
    tagDetail: string | null;
    bombPlanted: boolean;
    bombDefused: boolean;
  }>;
  coachNotes?: string[];
}): ReportData {
  const { match, demo, rounds, teamName, coachNotes = [] } = data;

  const mapDef = MAP_DEFINITIONS[match.mapName];

  // ─── Meta ───────────────────────────────────────────────────
  const meta: ReportMeta = {
    generatedAt: new Date().toLocaleString("cs-CZ"),
    mapName: match.mapName,
    mapDisplayName: mapDef?.displayName ?? match.mapName.replace("de_", "").toUpperCase(),
    teamName,
    opponentName: match.teamTName,
    matchType: MATCH_TYPE_LABELS[demo.matchType] ?? demo.matchType,
    playedAt: match.playedAt ? new Date(match.playedAt).toLocaleString("cs-CZ") : null,
  };

  // ─── Souhrn zápasu ──────────────────────────────────────────
  const totalRounds = rounds.length;
  const ctWins = rounds.filter((r) => r.winnerSide === "ct").length;
  const bombPlanted = rounds.filter((r) => r.bombPlanted).length;
  const bombDefused = rounds.filter((r) => r.bombDefused).length;
  const avgDuration = rounds.reduce((s, r) => s + r.durationSec, 0) / totalRounds;

  const matchSummary: MatchSummary = {
    scoreCt: match.scoreCt,
    scoreT: match.scoreT,
    totalRounds,
    ctWinRate: parseFloat((ctWins / totalRounds).toFixed(3)),
    tWinRate: parseFloat(((totalRounds - ctWins) / totalRounds).toFixed(3)),
    averageRoundDuration: parseFloat(avgDuration.toFixed(1)),
    bombPlantRate: parseFloat((bombPlanted / totalRounds).toFixed(3)),
    bombDefuseRate: bombPlanted > 0 ? parseFloat((bombDefused / bombPlanted).toFixed(3)) : 0,
  };

  // ─── Economy souhrn ─────────────────────────────────────────
  const ecoAnalysis = analyzeEconomy(rounds);
  const { summary: ecoSummary } = ecoAnalysis;

  const economySummarySection: EconomySummarySection = {
    ctAvgEquip: ecoSummary.ctAvgEquipmentValue,
    tAvgEquip: ecoSummary.tAvgEquipmentValue,
    ctEcoRounds: ecoSummary.ctTotalEcoRounds,
    tEcoRounds: ecoSummary.tTotalEcoRounds,
    ctEcoWinRate: `${Math.round(ecoSummary.ctEcoWinRate * 100)}%`,
    tEcoWinRate: `${Math.round(ecoSummary.tEcoWinRate * 100)}%`,
    criticalLosses: ecoSummary.criticalLossRounds,
    chartData: rounds.map((r) => ({
      kolo: r.roundNumber,
      "CT Ekonomika": r.ctEconomy,
      "T Ekonomika": r.tEconomy,
    })),
  };

  // ─── Analýza kol ────────────────────────────────────────────
  const tagCounts: Record<string, number> = {};
  for (const r of rounds) {
    const tag = r.autoTag ?? "UNKNOWN";
    tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
  }

  const tagDistribution = Object.entries(tagCounts)
    .sort(([, a], [, b]) => b - a)
    .map(([tag, count]) => ({
      tag,
      label: TAG_META[tag]?.label ?? tag,
      count,
      color: TAG_META[tag]?.color ?? "#94a3b8",
    }));

  const situationalTags = [
    "LOST_5V3", "LATE_ROTATION", "FAILED_RETAKE",
    "NO_TRADE", "LOW_UTILITY_USAGE", "OPENING_DEATH_UNTRADED",
  ];

  const problematicRounds = rounds
    .filter((r) => r.autoTag && situationalTags.includes(r.autoTag))
    .map((r) => ({
      roundNumber: r.roundNumber,
      tag: r.autoTag!,
      detail: r.tagDetail ?? TAG_META[r.autoTag!]?.label ?? r.autoTag!,
      side: r.winnerSide === "ct" ? "T prohralo" : "CT prohralo",
    }));

  const roundAnalysis: RoundAnalysisSection = { tagDistribution, problematicRounds };

  // ─── Klíčové momenty ────────────────────────────────────────
  const keyMoments: KeyMoment[] = [];

  for (const r of rounds) {
    if (r.autoTag === "LOST_5V3") {
      keyMoments.push({
        roundNumber: r.roundNumber,
        type: "lost_advantage",
        description: `Kolo ${r.roundNumber}: ${r.tagDetail ?? "Ztracená výhoda"}`,
        impact: "negative",
      });
    }
    if (r.autoTag === "ECO_WIN") {
      keyMoments.push({
        roundNumber: r.roundNumber,
        type: "eco_win",
        description: `Kolo ${r.roundNumber}: Eko překvapení!`,
        impact: "positive",
      });
    }
    if (r.autoTag === "FULL_BUY_LOSS" && r.ctEconomy > 5000) {
      keyMoments.push({
        roundNumber: r.roundNumber,
        type: "critical_loss",
        description: `Kolo ${r.roundNumber}: Prohrán plný buy (CT $${r.ctEconomy}) – kritická ztráta ekonomiky`,
        impact: "negative",
      });
    }
  }

  // ─── Map control (mock data) ─────────────────────────────────
  const zones = (mapDef?.zones ?? []).map((z) => ({
    name: z.name,
    ctPercent: Math.floor(Math.random() * 40) + 30, // mock 30–70%
    tPercent: 0,
    dominant: "contested" as const,
  }));
  zones.forEach((z) => {
    z.tPercent = 100 - z.ctPercent;
    z.dominant = z.ctPercent > 65 ? "ct" : z.tPercent > 65 ? "t" : "contested";
  });

  const mapControl: MapControlSection = {
    mapId: match.mapName,
    mapName: mapDef?.displayName ?? match.mapName,
    zones,
  };

  // ─── Doporučení ─────────────────────────────────────────────
  const recommendations: Recommendation[] = [];

  if (problematicRounds.filter((r) => r.tag === "LATE_ROTATION").length >= 2) {
    recommendations.push({
      priority: "high",
      category: "rotations",
      title: "Opakující se pozdní rotace",
      description: `V ${problematicRounds.filter((r) => r.tag === "LATE_ROTATION").length} kolech CT strána rotovala příliš pozdě. Doporučujeme trénovat informační hru a rotační timing – zejména střední kontrolu mapy.`,
    });
  }

  if (ecoSummary.criticalLossRounds.length >= 3) {
    recommendations.push({
      priority: "high",
      category: "economy",
      title: "Opakující se prohry full-buy kol",
      description: `Tým prohrál ${ecoSummary.criticalLossRounds.length} full-buy kol. Doporučujeme analyzovat postup v koupených kolech – zejména utility setup a inicializaci útoku.`,
    });
  }

  if (problematicRounds.filter((r) => r.tag === "LOW_UTILITY_USAGE").length >= 2) {
    recommendations.push({
      priority: "medium",
      category: "utility",
      title: "Nedostatečné využití utility",
      description: "Tým opakovaně nevyužil dostupné granáty. Zaveďte pravidlo: před každou entry / popem musí zaznít aspoň jeden smoke a jeden flash.",
    });
  }

  if (problematicRounds.filter((r) => r.tag === "NO_TRADE").length >= 2) {
    recommendations.push({
      priority: "medium",
      category: "teamplay",
      title: "Chybí výměny (trades)",
      description: "Hráči vstupují do duelu bez podpory spoluhráče v dosahu. Nacvičte taktiku 'double peek' a komunikaci při entryování.",
    });
  }

  // Obecné doporučení vždy přidáme
  recommendations.push({
    priority: "low",
    category: "general",
    title: "Pokračovat v analýze dem",
    description: "Nahrávejte dema pravidelně pro sledování trendů v čase. Porovnávejte win rate per mapa a económický průběh zápasů.",
  });

  return {
    meta,
    matchSummary,
    economySummary: economySummarySection,
    roundAnalysis,
    keyMoments,
    coachNotes,
    mapControl,
    recommendations,
  };
}

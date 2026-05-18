/**
 * Economy modul – Economy Twin analýza
 *
 * Výpočet:
 *  - buy_type (full_buy | force_buy | eco | save) per kolo per tým
 *  - risk_score 0–100 (kde 100 = maximální ekonomické riziko)
 *  - recommendation (česky)
 */

export type BuyType = "full_buy" | "force_buy" | "eco" | "save" | "pistol";

export interface EconomyRound {
  roundNumber: number;
  ctBuyType: BuyType;
  tBuyType: BuyType;
  ctEconomy: number;
  tEconomy: number;
  ctCash: number;
  tCash: number;
  ctRiskScore: number;
  tRiskScore: number;
  ctRecommendation: string;
  tRecommendation: string;
  winnerSide: "ct" | "t";
}

export interface EconomyAnalysis {
  rounds: EconomyRound[];
  summary: EconomySummary;
}

export interface EconomySummary {
  ctTotalEcoRounds: number;
  tTotalEcoRounds: number;
  ctTotalForceRounds: number;
  tTotalForceRounds: number;
  ctEcoWinRate: number; // 0–1
  tEcoWinRate: number;
  ctAvgEquipmentValue: number;
  tAvgEquipmentValue: number;
  economicAdvantageRounds: number[]; // kola, kde jeden tým měl >$3000 výhodu
  criticalLossRounds: number[];      // prohraná full buy kola
}

// ─── Prahy ────────────────────────────────────────────────────
const THRESHOLDS = {
  save:     1200,
  eco:      2000,
  force:    3500,
  fullBuy:  4000,
  pistol:    800,
} as const;

// ─── Klasifikace nákupu ───────────────────────────────────────
export function classifyBuyType(equipValue: number, roundNumber: number): BuyType {
  if (roundNumber === 1 || roundNumber === 14) return "pistol";
  if (equipValue <= THRESHOLDS.save)   return "save";
  if (equipValue <= THRESHOLDS.eco)    return "eco";
  if (equipValue <= THRESHOLDS.force)  return "force_buy";
  return "full_buy";
}

// ─── Výpočet rizikového skóre (0–100) ────────────────────────
export function calcRiskScore(
  ownEquipValue: number,
  oppEquipValue: number,
  ownCash: number
): number {
  // Základ: ekonomická nevýhoda oproti soupeři
  const equipDiff = oppEquipValue - ownEquipValue;
  const equipRisk = Math.min(50, Math.max(0, (equipDiff / 5000) * 50));

  // Hotovostní rezerva
  const cashRisk = ownCash < 1000 ? 30 : ownCash < 2000 ? 15 : 0;

  // Celkový risk score
  return Math.min(100, Math.round(equipRisk + cashRisk));
}

// ─── Doporučení v češtině ─────────────────────────────────────
export function generateRecommendation(
  buyType: BuyType,
  riskScore: number,
  side: "ct" | "t",
  winnerSide: "ct" | "t"
): string {
  const didWin = side === winnerSide;

  if (buyType === "pistol") {
    return didWin
      ? "Pistolové kolo vyhráno – výborný základ pro ekonomiku."
      : "Pistolové kolo prohráno – zvažte eco nebo force buy v dalším kole.";
  }

  if (buyType === "save") {
    return "Šetření – správné rozhodnutí pro zachování ekonomiky do dalšího kola.";
  }

  if (buyType === "eco") {
    if (didWin) return "Eko překvapení! Výhra s malou investicí dává velkou ekonomickou výhodu.";
    if (riskScore > 60) return "Eko prohráno – tým je nyní v ekonomické krizi. Zvažte force buy nebo save.";
    return "Eko prohráno – předpokládaný výsledek, ekonomika zůstává zachována.";
  }

  if (buyType === "force_buy") {
    if (didWin) return "Force buy uspěl – skvělý obrat! Ekonomika se stabilizuje.";
    if (riskScore > 70) return "Force buy prohrán s vysokým rizikem – tým může být v ekonomickém kolapsu.";
    return "Force buy prohrán – ekonomika oslabena, zvažte úplný reset (eco/save).";
  }

  // full_buy
  if (didWin) return "Full buy výhra – silná pozice, udržujte ekonomiku pro další kola.";
  if (riskScore > 50) return "Full buy prohrán – ekonomika výrazně oslabena. Doporučeno eco nebo save.";
  return "Full buy prohrán – ekonomika pod tlakem, ale zvládnutelné. Zvažte half-buy.";
}

// ─── Hlavní analytická funkce ─────────────────────────────────
export function analyzeEconomy(
  rounds: Array<{
    roundNumber: number;
    ctEconomy: number;
    tEconomy: number;
    ctCash: number;
    tCash: number;
    winnerSide: string;
  }>
): EconomyAnalysis {
  const analyzed: EconomyRound[] = rounds.map((r) => {
    const ctBuyType = classifyBuyType(r.ctEconomy, r.roundNumber);
    const tBuyType  = classifyBuyType(r.tEconomy,  r.roundNumber);
    const winnerSide = r.winnerSide as "ct" | "t";

    const ctRiskScore = calcRiskScore(r.ctEconomy, r.tEconomy, r.ctCash);
    const tRiskScore  = calcRiskScore(r.tEconomy,  r.ctEconomy, r.tCash);

    return {
      roundNumber:       r.roundNumber,
      ctBuyType,
      tBuyType,
      ctEconomy:         r.ctEconomy,
      tEconomy:          r.tEconomy,
      ctCash:            r.ctCash,
      tCash:             r.tCash,
      ctRiskScore,
      tRiskScore,
      ctRecommendation:  generateRecommendation(ctBuyType, ctRiskScore, "ct", winnerSide),
      tRecommendation:   generateRecommendation(tBuyType,  tRiskScore,  "t",  winnerSide),
      winnerSide,
    };
  });

  // Souhrn
  const ctEcoRounds    = analyzed.filter((r) => r.ctBuyType === "eco");
  const tEcoRounds     = analyzed.filter((r) => r.tBuyType  === "eco");
  const ctForceRounds  = analyzed.filter((r) => r.ctBuyType === "force_buy");
  const tForceRounds   = analyzed.filter((r) => r.tBuyType  === "force_buy");

  const ctEcoWins  = ctEcoRounds.filter((r) => r.winnerSide === "ct").length;
  const tEcoWins   = tEcoRounds.filter((r)  => r.winnerSide === "t").length;

  const economicAdvantageRounds = analyzed
    .filter((r) => Math.abs(r.ctEconomy - r.tEconomy) > 3000)
    .map((r) => r.roundNumber);

  const criticalLossRounds = analyzed
    .filter((r) => r.ctBuyType === "full_buy" && r.winnerSide !== "ct")
    .map((r) => r.roundNumber);

  const summary: EconomySummary = {
    ctTotalEcoRounds:       ctEcoRounds.length,
    tTotalEcoRounds:        tEcoRounds.length,
    ctTotalForceRounds:     ctForceRounds.length,
    tTotalForceRounds:      tForceRounds.length,
    ctEcoWinRate:           ctEcoRounds.length > 0 ? ctEcoWins / ctEcoRounds.length : 0,
    tEcoWinRate:            tEcoRounds.length  > 0 ? tEcoWins  / tEcoRounds.length  : 0,
    ctAvgEquipmentValue:    Math.round(analyzed.reduce((s, r) => s + r.ctEconomy, 0) / analyzed.length),
    tAvgEquipmentValue:     Math.round(analyzed.reduce((s, r) => s + r.tEconomy,  0) / analyzed.length),
    economicAdvantageRounds,
    criticalLossRounds,
  };

  return { rounds: analyzed, summary };
}

// ─── Barvy pro UI ─────────────────────────────────────────────
export const BUY_TYPE_COLORS: Record<BuyType, string> = {
  pistol:    "#8b5cf6",
  save:      "#6b7280",
  eco:       "#ef4444",
  force_buy: "#f97316",
  full_buy:  "#22c55e",
};

export const BUY_TYPE_LABELS: Record<BuyType, string> = {
  pistol:    "Pistol",
  save:      "Save",
  eco:       "Eko",
  force_buy: "Force buy",
  full_buy:  "Full buy",
};

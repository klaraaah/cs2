/**
 * Rule engine pro automatické tagování kol CS2.
 * Deterministická pravidla – žádné ML v MVP.
 *
 * Podporované tagy:
 *  PISTOL_WIN / PISTOL_LOSS
 *  ECO_WIN / ECO_LOSS
 *  FORCE_BUY_WIN / FORCE_BUY_LOSS
 *  FULL_BUY_WIN / FULL_BUY_LOSS
 *  SAVE
 *  OVERTIME_PISTOL
 *  LOST_5V3
 *  LATE_ROTATION
 *  FAILED_RETAKE
 *  NO_TRADE
 *  LOW_UTILITY_USAGE
 *  OPENING_DEATH_UNTRADED
 */

import type { ParsedRound, ParsedKill } from "./mock-parser";

// ─── Ekonomické prahy ($) ────────────────────────────────────
const ECO_THRESHOLD        = 2000; // pod touto hodnotou = eco
const FORCE_BUY_THRESHOLD  = 3500; // mezi ECO a FULL = force
const FULL_BUY_THRESHOLD   = 4000; // nad touto hodnotou = full buy
const SAVE_THRESHOLD       = 1200; // prakticky nic nekoupili

// ─── Utility prahy ────────────────────────────────────────────
const MIN_UTILITY_THRESHOLD = 2; // minimální počet granátů (5v5 za kolo)

export interface TagResult {
  tag: string;
  confidence: number;
  detail: string;
}

// ─── Pomocné funkce ───────────────────────────────────────────

function isPistolRound(roundNumber: number): boolean {
  return roundNumber === 1 || roundNumber === 14 || roundNumber === 15; // 15 může být OT pistol
}

function classifyBuyType(economy: number): "eco" | "force" | "full" | "save" {
  if (economy <= SAVE_THRESHOLD)    return "save";
  if (economy <= ECO_THRESHOLD)     return "eco";
  if (economy <= FORCE_BUY_THRESHOLD) return "force";
  return "full";
}

// Sledování počtu žijících hráčů v průběhu kola na základě kill eventů
function getAliveCountsAtPeak(
  kills: ParsedKill[],
  initialCt: number,
  initialT: number
): { maxCtAdvantage: number; maxTAdvantage: number } {
  const sortedKills = [...kills].sort((a, b) => a.tick - b.tick);
  let aliveCt = initialCt;
  let aliveT  = initialT;
  let maxCtAdvantage = 0;
  let maxTAdvantage  = 0;

  for (const k of sortedKills) {
    // Určujeme stranu oběti (zjednodušeně podle SteamID prefixu)
    const vicIdNum = parseInt(k.victimSteamId.slice(-5));
    if (vicIdNum <= 5) aliveCt = Math.max(0, aliveCt - 1);
    else               aliveT  = Math.max(0, aliveT  - 1);

    const ctAdv = aliveCt - aliveT;
    const tAdv  = aliveT  - aliveCt;
    if (ctAdv > maxCtAdvantage) maxCtAdvantage = ctAdv;
    if (tAdv  > maxTAdvantage)  maxTAdvantage  = tAdv;
  }

  return { maxCtAdvantage, maxTAdvantage };
}

// ─── Pravidla taggeru ────────────────────────────────────────

function ruleEconomyTag(round: ParsedRound): TagResult {
  const buyingTeamEco  = round.ctEconomy;   // CT nakupující tým (zjednodušení)
  const oppTeamEco     = round.tEconomy;
  const ctWon          = round.winnerSide === "ct";

  const ctBuyType  = classifyBuyType(buyingTeamEco);
  const tBuyType   = classifyBuyType(oppTeamEco);

  if (isPistolRound(round.roundNumber)) {
    return {
      tag: ctWon ? "PISTOL_WIN" : "PISTOL_LOSS",
      confidence: 0.99,
      detail: ctWon ? "Pistolové kolo – výhra CT strany" : "Pistolové kolo – výhra T strany",
    };
  }

  // Save kolo
  if (ctBuyType === "save") {
    return {
      tag: ctWon ? "FULL_BUY_WIN" : "SAVE",
      confidence: 0.92,
      detail: "CT strana šetřila ekonomiku",
    };
  }

  // Eco kolo CT
  if (ctBuyType === "eco" && oppTeamEco > FULL_BUY_THRESHOLD) {
    return {
      tag: ctWon ? "ECO_WIN" : "ECO_LOSS",
      confidence: 0.95,
      detail: ctWon
        ? "Eko CT strany – překvapivá výhra"
        : "Eko CT strany – prohráno (očekávané)",
    };
  }

  // Eco kolo T
  if (tBuyType === "eco" && buyingTeamEco > FULL_BUY_THRESHOLD) {
    return {
      tag: ctWon ? "ECO_LOSS" : "ECO_WIN",
      confidence: 0.95,
      detail: ctWon
        ? "Eko T strany – CT vyhrálo (očekávané)"
        : "Eko T strany – překvapivá výhra T",
    };
  }

  // Force buy
  if (ctBuyType === "force") {
    return {
      tag: ctWon ? "FORCE_BUY_WIN" : "FORCE_BUY_LOSS",
      confidence: 0.88,
      detail: ctWon
        ? "CT force buy uspěl"
        : "CT force buy prohrán",
    };
  }

  if (tBuyType === "force") {
    return {
      tag: ctWon ? "FORCE_BUY_LOSS" : "FORCE_BUY_WIN",
      confidence: 0.88,
      detail: ctWon
        ? "T force buy prohrán"
        : "T force buy uspěl",
    };
  }

  // Full buy
  return {
    tag: ctWon ? "FULL_BUY_WIN" : "FULL_BUY_LOSS",
    confidence: 0.90,
    detail: ctWon
      ? "Full buy CT – výhra"
      : "Full buy CT – prohrán",
  };
}

function ruleLost5v3(round: ParsedRound): TagResult | null {
  const TEAM_SIZE = 5;
  const { maxCtAdvantage, maxTAdvantage } = getAliveCountsAtPeak(
    round.killEvents,
    TEAM_SIZE,
    TEAM_SIZE
  );

  if (maxCtAdvantage >= 2 && round.winnerSide !== "ct") {
    return {
      tag: "LOST_5V3",
      confidence: 0.89,
      detail: `CT ztratili výhodu ${TEAM_SIZE}v${TEAM_SIZE - maxCtAdvantage} – prohrané kolo`,
    };
  }
  if (maxTAdvantage >= 2 && round.winnerSide !== "t") {
    return {
      tag: "LOST_5V3",
      confidence: 0.89,
      detail: `T ztratili výhodu ${TEAM_SIZE}v${TEAM_SIZE - maxTAdvantage} – prohrané kolo`,
    };
  }
  return null;
}

function ruleLateRotation(round: ParsedRound): TagResult | null {
  if (!round.bombPlanted || round.winnerSide !== "t") return null;

  const plantTime = round.durationSec * 0.65; // bomba zasazena v posledních 35%
  if (plantTime > 60 && round.bombPlanted) {
    return {
      tag: "LATE_ROTATION",
      confidence: 0.87,
      detail: `Bomba zasazena po ${plantTime.toFixed(0)}s – pozdní rotace CT na ${round.bombSite ?? "site"}`,
    };
  }
  return null;
}

function ruleFailedRetake(round: ParsedRound): TagResult | null {
  if (!round.bombPlanted) return null;
  if (round.bombDefused) {
    // Úspěšné zneškodnění = failed retake pro T stranu
    return {
      tag: "FAILED_RETAKE",
      confidence: 0.84,
      detail: `T selhali při retake ${round.bombSite ?? "site"} – bomba zneškodněna CT`,
    };
  }
  return null;
}

function ruleNoTrade(round: ParsedRound): TagResult | null {
  const kills = [...round.killEvents].sort((a, b) => a.tick - b.tick);
  if (kills.length < 2) return null;

  // Kontrola prvního kill: zemřel útočník bez rychlé výměny?
  const firstKill = kills[0];
  const TRADE_WINDOW_TICKS = 384; // ~3 sekundy při 128tick

  const attackerSubsequentlyDied = kills.some(
    (k) =>
      k.victimSteamId === firstKill.attackerSteamId &&
      k.tick - firstKill.tick > TRADE_WINDOW_TICKS
  );

  if (attackerSubsequentlyDied) {
    const tradeKill = kills.find(
      (k) =>
        k.victimSteamId === firstKill.attackerSteamId &&
        k.tick > firstKill.tick &&
        k.tick - firstKill.tick <= TRADE_WINDOW_TICKS
    );
    if (!tradeKill) {
      return {
        tag: "NO_TRADE",
        confidence: 0.80,
        detail: `Hráč zemřel bez okamžité výměny (${firstKill.weapon})`,
      };
    }
  }
  return null;
}

function ruleLowUtilityUsage(round: ParsedRound): TagResult | null {
  if (isPistolRound(round.roundNumber)) return null;

  const totalUtility = round.players.reduce((sum, p) => sum + (p.utilityThrown ?? 0), 0);
  const expectedUtility = round.players.length * 0.8; // přibližně

  if (totalUtility < MIN_UTILITY_THRESHOLD && expectedUtility > MIN_UTILITY_THRESHOLD) {
    const losingTeam = round.winnerSide === "ct" ? "T" : "CT";
    return {
      tag: "LOW_UTILITY_USAGE",
      confidence: 0.78,
      detail: `${losingTeam} strana použila jen ${totalUtility} granátů – nízké využití utility`,
    };
  }
  return null;
}

function ruleOpeningDeathUntraded(round: ParsedRound): TagResult | null {
  const kills = [...round.killEvents].sort((a, b) => a.tick - b.tick);
  if (kills.length === 0) return null;

  const openingKill = kills[0];
  const EARLY_THRESHOLD_TICKS = 640; // ~5s začátek kola
  if (openingKill.tick > EARLY_THRESHOLD_TICKS) return null;

  const TRADE_WINDOW_TICKS = 384;
  const tradeExists = kills.some(
    (k) =>
      k !== openingKill &&
      k.victimSteamId === openingKill.attackerSteamId &&
      k.tick - openingKill.tick <= TRADE_WINDOW_TICKS
  );

  if (!tradeExists && openingKill.attackerSteamId) {
    return {
      tag: "OPENING_DEATH_UNTRADED",
      confidence: 0.83,
      detail: `Útočník v opening duel zemřel bez výměny (${openingKill.weapon}, ${openingKill.headshot ? "HS" : "body"})`,
    };
  }
  return null;
}

// ─── Hlavní funkce taggeru ────────────────────────────────────

export function applyTagRules(round: ParsedRound): TagResult {
  // Situační pravidla mají přednost (větší výpovední hodnota)
  const situationalRules = [
    ruleLost5v3,
    ruleLateRotation,
    ruleFailedRetake,
    ruleNoTrade,
    ruleLowUtilityUsage,
    ruleOpeningDeathUntraded,
  ];

  for (const rule of situationalRules) {
    const result = rule(round);
    if (result) return result;
  }

  // Fallback na ekonomický tag
  return ruleEconomyTag(round);
}

// ─── Export pro unit testy ───────────────────────────────────
export {
  ruleEconomyTag,
  ruleLost5v3,
  ruleLateRotation,
  ruleFailedRetake,
  ruleNoTrade,
  ruleLowUtilityUsage,
  ruleOpeningDeathUntraded,
};

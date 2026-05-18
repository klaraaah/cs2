/**
 * Mock demo parser pro MVP.
 * V produkci nahradit @laihoe/demoparser2 (Rust bindings pro CS2 .dem formát).
 *
 * BEZPEČNOSTNÍ OMEZENÍ:
 * - Pouze post-match analýza
 * - Žádný přístup k živé paměti CS2
 * - Žádné overlay ani real-time rady
 */

import { prisma } from "@/lib/prisma";
import { applyTagRules } from "@/lib/demo-parser/tag-engine";
import { DemoStatus, JobStatus, RoundTag } from "@prisma/client";

export interface ParsedRound {
  roundNumber: number;
  winnerSide: "ct" | "t";
  endReason: "elimination" | "bomb_planted" | "bomb_defused" | "time";
  durationSec: number;
  ctEconomy: number;
  tEconomy: number;
  ctCash: number;
  tCash: number;
  bombPlanted: boolean;
  bombSite?: "A" | "B";
  bombDefused: boolean;
  players: ParsedPlayer[];
  killEvents: ParsedKill[];
  positions: ParsedPosition[];
}

export interface ParsedPlayer {
  steamId: string;
  playerName: string;
  side: "ct" | "t";
  startHp: number;
  startArmor: number;
  hasHelmet: boolean;
  weaponPrimary: string;
  weaponSecond: string;
  cashStart: number;
  cashSpent: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  survived: boolean;
  utilityThrown: number;
}

export interface ParsedKill {
  tick: number;
  timeSec: number;
  attackerSteamId?: string;
  victimSteamId: string;
  weapon: string;
  headshot: boolean;
  wallbang: boolean;
  blind: boolean;
  attackerX?: number;
  attackerY?: number;
  victimX?: number;
  victimY?: number;
}

export interface ParsedPosition {
  steamId: string;
  tick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  alive: boolean;
}

// ─── Generátor náhodných mock dat ────────────────────────────

const WEAPONS_T  = ["ak47", "ak47", "ak47", "ssg08", "galil", "deagle"];
const WEAPONS_CT = ["m4a1", "m4a4", "awp", "famas", "mp9", "deagle"];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min: number, max: number): number {
  return parseFloat((Math.random() * (max - min) + min).toFixed(2));
}

function randBool(probability = 0.5): boolean {
  return Math.random() < probability;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateMockRounds(totalRounds: number, teamCtScore: number): ParsedRound[] {
  const rounds: ParsedRound[] = [];
  const steamIds = [
    "76561198000000001",
    "76561198000000002",
    "76561198000000003",
    "76561198000000004",
    "76561198000000005",
    "76561198000000011",
    "76561198000000012",
    "76561198000000013",
    "76561198000000014",
    "76561198000000015",
  ];

  for (let i = 1; i <= totalRounds; i++) {
    const isPistol = i === 1 || i === 14;
    const ctSide = i <= 12 ? "ct" : "t"; // strany se otočí po polotime
    const tSide = ctSide === "ct" ? "t" : "ct";

    const winnerIsOurSide = Math.random() < 0.55;
    const winnerSide: "ct" | "t" = winnerIsOurSide ? ctSide : tSide;

    const endReasons: Array<"elimination" | "bomb_planted" | "bomb_defused" | "time"> = ["elimination", "elimination", "elimination", "bomb_planted", "bomb_defused"];
    const endReason = isPistol ? "elimination" : pickRandom(endReasons);
    const bombPlanted = endReason === "bomb_planted" || endReason === "bomb_defused";
    const bombSite: "A" | "B" | undefined = bombPlanted ? (randBool() ? "A" : "B") : undefined;
    const bombDefused = endReason === "bomb_defused";

    const ctEconomy = isPistol ? 800 : randInt(2000, 5800);
    const tEconomy  = isPistol ? 800 : randInt(1800, 5600);

    const ctPlayers: ParsedPlayer[] = steamIds.slice(0, 5).map((sid) => ({
      steamId: sid,
      playerName: `CT_${sid.slice(-4)}`,
      side: "ct",
      startHp: 100,
      startArmor: isPistol ? 0 : 100,
      hasHelmet: !isPistol,
      weaponPrimary: isPistol ? "usp_s" : pickRandom(WEAPONS_CT),
      weaponSecond: "usp_s",
      cashStart: Math.floor(ctEconomy / 5) + randInt(-200, 200),
      cashSpent: isPistol ? 200 : randInt(1200, 4800),
      kills: randInt(0, 3),
      deaths: randBool(0.4) ? 1 : 0,
      assists: randInt(0, 2),
      damage: randInt(40, 280),
      survived: randBool(0.5),
      utilityThrown: isPistol ? 0 : randInt(0, 4),
    }));

    const tPlayers: ParsedPlayer[] = steamIds.slice(5, 10).map((sid) => ({
      steamId: sid,
      playerName: `T_${sid.slice(-4)}`,
      side: "t",
      startHp: 100,
      startArmor: isPistol ? 0 : randInt(50, 100),
      hasHelmet: !isPistol && randBool(0.7),
      weaponPrimary: isPistol ? "glock" : pickRandom(WEAPONS_T),
      weaponSecond: "glock",
      cashStart: Math.floor(tEconomy / 5) + randInt(-200, 200),
      cashSpent: isPistol ? 200 : randInt(1200, 4800),
      kills: randInt(0, 3),
      deaths: randBool(0.4) ? 1 : 0,
      assists: randInt(0, 2),
      damage: randInt(40, 280),
      survived: randBool(0.5),
      utilityThrown: isPistol ? 0 : randInt(0, 4),
    }));

    // Mock kill events
    const killEvents: ParsedKill[] = [];
    const killCount = randInt(2, 8);
    for (let k = 0; k < killCount; k++) {
      killEvents.push({
        tick: randInt(128, 3200),
        timeSec: randFloat(1, 25),
        attackerSteamId: pickRandom(steamIds),
        victimSteamId: pickRandom(steamIds),
        weapon: pickRandom([...WEAPONS_CT, ...WEAPONS_T]),
        headshot: randBool(0.35),
        wallbang: randBool(0.05),
        blind: randBool(0.08),
        attackerX: randFloat(-1800, 1800),
        attackerY: randFloat(-1800, 1800),
        victimX: randFloat(-1800, 1800),
        victimY: randFloat(-1800, 1800),
      });
    }

    // Mock position samples (zjednodušené)
    const positions: ParsedPosition[] = [];
    for (let tick = 128; tick <= 3200; tick += 128) {
      for (const sid of steamIds) {
        positions.push({
          steamId: sid,
          tick,
          x: randFloat(-1800, 1800),
          y: randFloat(-1800, 1800),
          z: randFloat(0, 200),
          yaw: randFloat(0, 360),
          alive: randBool(0.7),
        });
      }
    }

    rounds.push({
      roundNumber: i,
      winnerSide,
      endReason,
      durationSec: randFloat(30, 115),
      ctEconomy,
      tEconomy,
      ctCash: Math.floor(ctEconomy * 1.2),
      tCash: Math.floor(tEconomy * 1.2),
      bombPlanted,
      bombSite,
      bombDefused,
      players: [...ctPlayers, ...tPlayers],
      killEvents,
      positions,
    });
  }

  return rounds;
}

// ─── Funkce pro worker: generuje mock kola s progress callbackem ──────────

/**
 * Generuje mock kola pro daný demoId a mapName.
 * Tato funkce je volána workerem jako placeholder pro skutečný @laihoe/demoparser2.
 *
 * V produkci: nahradit tuto funkci skutečným parserem.
 */
export async function generateMockRoundsFromFile(
  demoId: string,
  mapName: string,
  onProgress?: (roundsDone: number, roundsTotal: number) => Promise<void>
): Promise<ParsedRound[]> {
  const totalRounds = randInt(18, 26);
  const ctScore     = randInt(8, 16);
  const rounds      = generateMockRounds(totalRounds, ctScore);

  // Simulace postupného parsování kol
  for (let i = 0; i < rounds.length; i++) {
    await new Promise((r) => setTimeout(r, 50)); // Simulace IO
    await onProgress?.(i + 1, rounds.length);
  }

  return rounds;
}

// ─── Hlavní funkce parsování (legacy – volána přímo z process route) ─────

export async function runMockParser(demoId: string): Promise<void> {
  // 1. Aktualizace stavu na PROCESSING
  await prisma.demo.update({
    where: { id: demoId },
    data: { status: DemoStatus.PROCESSING },
  });

  const job = await prisma.processingJob.create({
    data: {
      demoId,
      status: JobStatus.RUNNING,
      progress: 0,
      workerId: `worker-${Date.now()}`,
      startedAt: new Date(),
    },
  });

  try {
    const demo = await prisma.demo.findUniqueOrThrow({ where: { id: demoId } });

    // 2. Simulace doby parsování
    await new Promise((r) => setTimeout(r, 500));

    await prisma.processingJob.update({
      where: { id: job.id },
      data: { progress: 20 },
    });

    // 3. Generování mock dat
    const totalRounds = randInt(18, 26);
    const ctScore = randInt(8, 16);
    const tScore = totalRounds - ctScore - Math.max(0, totalRounds - 24);
    const rounds = generateMockRounds(totalRounds, ctScore);

    await prisma.processingJob.update({
      where: { id: job.id },
      data: { progress: 40 },
    });

    // 4. Vytvoření záznamu zápasu
    const mapDisplay = demo.mapName.replace("de_", "").toUpperCase();
    const match = await prisma.match.create({
      data: {
        demoId,
        mapName: demo.mapName,
        teamCtName: "Storm A",
        teamTName: "Soupeř XYZ",
        scoreCt: ctScore,
        scoreT: tScore,
        overtimes: 0,
        playedAt: new Date(),
        tickrate: 128,
      },
    });

    await prisma.processingJob.update({
      where: { id: job.id },
      data: { progress: 60 },
    });

    // 5. Uložení kol s tagingy
    for (const r of rounds) {
      const tagResult = applyTagRules(r);

      const round = await prisma.round.create({
        data: {
          matchId: match.id,
          roundNumber: r.roundNumber,
          winnerSide: r.winnerSide,
          endReason: r.endReason,
          durationSec: r.durationSec,
          ctEconomy: r.ctEconomy,
          tEconomy: r.tEconomy,
          ctCash: r.ctCash,
          tCash: r.tCash,
          autoTag: tagResult.tag as RoundTag,
          tagConfidence: tagResult.confidence,
          tagDetail: tagResult.detail,
          bombPlanted: r.bombPlanted,
          bombSite: r.bombSite,
          bombDefused: r.bombDefused,
        },
      });

      // Hráči
      await prisma.roundPlayer.createMany({
        data: r.players.map((p) => ({ roundId: round.id, ...p })),
        skipDuplicates: true,
      });

      // Kill eventy
      await prisma.killEvent.createMany({
        data: r.killEvents.map((k) => ({ roundId: round.id, ...k })),
        skipDuplicates: true,
      });

      // Pozice (uložíme jen každé 4. kolo pro výkon seedu)
      if (r.roundNumber % 4 === 0) {
        await prisma.positionSample.createMany({
          data: r.positions.map((p) => ({ roundId: round.id, ...p })),
          skipDuplicates: true,
        });
      }
    }

    await prisma.processingJob.update({
      where: { id: job.id },
      data: { progress: 90 },
    });

    // 6. Finalizace
    await prisma.demo.update({
      where: { id: demoId },
      data: { status: DemoStatus.DONE },
    });

    await prisma.processingJob.update({
      where: { id: job.id },
      data: { status: JobStatus.COMPLETED, progress: 100, finishedAt: new Date() },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Neznámá chyba parsování";
    await prisma.demo.update({
      where: { id: demoId },
      data: { status: DemoStatus.ERROR },
    });
    await prisma.processingJob.update({
      where: { id: job.id },
      data: { status: JobStatus.FAILED, errorMsg: msg, finishedAt: new Date() },
    });
    throw err;
  }
}

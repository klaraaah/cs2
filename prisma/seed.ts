/**
 * Seed data pro RoundForge AI – česká testovací data
 * Spustit: npm run db:seed
 */
import { PrismaClient, UserRole, MatchType, DemoStatus, JobStatus, RoundTag } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Spouštím seed databáze...");

  // ─── Organizace ───────────────────────────────────────────────
  const org = await prisma.organization.upsert({
    where: { slug: "storm-esports" },
    update: {},
    create: {
      name: "Storm Esports",
      slug: "storm-esports",
    },
  });
  console.log(`✅ Organizace: ${org.name}`);

  // ─── Uživatelé ────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash("heslo123", 12);

  const owner = await prisma.user.upsert({
    where: { email: "martin@storm-esports.cz" },
    update: {},
    create: {
      email: "martin@storm-esports.cz",
      passwordHash,
      name: "Martin Novák",
      role: UserRole.OWNER,
      organizationId: org.id,
    },
  });

  const coach = await prisma.user.upsert({
    where: { email: "jana@storm-esports.cz" },
    update: {},
    create: {
      email: "jana@storm-esports.cz",
      passwordHash,
      name: "Jana Procházková",
      role: UserRole.COACH,
      organizationId: org.id,
    },
  });

  const analyst = await prisma.user.upsert({
    where: { email: "tomas@storm-esports.cz" },
    update: {},
    create: {
      email: "tomas@storm-esports.cz",
      passwordHash,
      name: "Tomáš Beneš",
      role: UserRole.ANALYST,
      organizationId: org.id,
    },
  });
  console.log(`✅ Uživatelé: ${owner.name}, ${coach.name}, ${analyst.name}`);

  // ─── Tým ──────────────────────────────────────────────────────
  const team = await prisma.team.upsert({
    where: { id: "team-storm-main" },
    update: {},
    create: {
      id: "team-storm-main",
      name: "Storm A",
      organizationId: org.id,
      mapPool: ["de_mirage", "de_inferno", "de_ancient", "de_nuke", "de_dust2"],
    },
  });
  console.log(`✅ Tým: ${team.name}`);

  // ─── Hráči ────────────────────────────────────────────────────
  const playersData = [
    { steamId: "76561198000000001", name: "StormFrost",  realName: "Ondřej Kratochvíl", role: "IGL"     },
    { steamId: "76561198000000002", name: "ViperCZ",     realName: "Lukáš Horáček",     role: "AWP"     },
    { steamId: "76561198000000003", name: "FlashPoint",  realName: "Marek Dvořáček",    role: "Entry"   },
    { steamId: "76561198000000004", name: "ShadowRift",  realName: "Jakub Šimánek",     role: "Support" },
    { steamId: "76561198000000005", name: "IronClad",    realName: "Pavel Zeman",       role: "Rifler"  },
  ];

  for (const p of playersData) {
    await prisma.player.upsert({
      where: { steamId: p.steamId },
      update: {},
      create: { ...p, teamId: team.id },
    });
  }
  console.log("✅ Hráči vytvořeni (5 hráčů)");

  // ─── Demo 1: Mirage scrim ─────────────────────────────────────
  const demo1 = await prisma.demo.upsert({
    where: { id: "demo-mirage-01" },
    update: {},
    create: {
      id: "demo-mirage-01",
      filename: "storm_vs_phantom_mirage_2024-05-01.dem",
      originalFilename: "storm_vs_phantom_mirage.dem",
      mapName: "de_mirage",
      matchType: MatchType.SCRIM,
      fileSize: 45_000_000,
      storageKey: "uploads/demo-mirage-01.dem",
      status: DemoStatus.DONE,
      teamId: team.id,
      uploadedById: coach.id,
    },
  });

  // Job pro demo1
  await prisma.processingJob.upsert({
    where: { id: "job-demo-mirage-01" },
    update: {},
    create: {
      id: "job-demo-mirage-01",
      demoId: demo1.id,
      status: JobStatus.COMPLETED,
      progress: 100,
      workerId: "worker-1",
      startedAt: new Date("2024-05-01T10:05:00Z"),
      finishedAt: new Date("2024-05-01T10:07:30Z"),
    },
  });

  // Zápas pro demo1
  const match1 = await prisma.match.upsert({
    where: { demoId: demo1.id },
    update: {},
    create: {
      demoId: demo1.id,
      mapName: "de_mirage",
      teamCtName: "Storm A",
      teamTName: "Phantom Gaming",
      scoreCt: 13,
      scoreT: 9,
      overtimes: 0,
      playedAt: new Date("2024-05-01T10:00:00Z"),
      tickrate: 128,
    },
  });

  // Kola pro zápas 1
  const roundsData: Array<{
    roundNumber: number;
    winnerSide: string;
    endReason: string;
    durationSec: number;
    ctEconomy: number;
    tEconomy: number;
    ctCash: number;
    tCash: number;
    autoTag: RoundTag;
    tagConfidence: number;
    tagDetail: string;
    bombPlanted: boolean;
    bombSite?: string;
    bombDefused: boolean;
  }> = [
    { roundNumber: 1,  winnerSide: "ct", endReason: "elimination", durationSec: 75, ctEconomy: 800, tEconomy: 800, ctCash: 800, tCash: 800, autoTag: RoundTag.PISTOL_WIN, tagConfidence: 0.99, tagDetail: "Pistolové kolo – výhra CT strany", bombPlanted: false, bombDefused: false },
    { roundNumber: 2,  winnerSide: "ct", endReason: "elimination", durationSec: 50, ctEconomy: 3100, tEconomy: 1000, ctCash: 3100, tCash: 1000, autoTag: RoundTag.ECO_LOSS, tagConfidence: 0.95, tagDetail: "Eko T strany – prohráno", bombPlanted: false, bombDefused: false },
    { roundNumber: 3,  winnerSide: "t",  endReason: "bomb_planted", durationSec: 105, ctEconomy: 4200, tEconomy: 3800, ctCash: 4200, tCash: 3800, autoTag: RoundTag.FULL_BUY_LOSS, tagConfidence: 0.88, tagDetail: "Full buy CT – prohráno po výbuchu bomby", bombPlanted: true, bombSite: "B", bombDefused: false },
    { roundNumber: 4,  winnerSide: "ct", endReason: "bomb_defused", durationSec: 115, ctEconomy: 3600, tEconomy: 4200, ctCash: 3600, tCash: 4200, autoTag: RoundTag.FAILED_RETAKE, tagConfidence: 0.82, tagDetail: "T strana selhala při retake – bomba zneškodněna", bombPlanted: true, bombSite: "A", bombDefused: true },
    { roundNumber: 5,  winnerSide: "ct", endReason: "elimination", durationSec: 90, ctEconomy: 4500, tEconomy: 2200, ctCash: 4500, tCash: 2200, autoTag: RoundTag.FORCE_BUY_LOSS, tagConfidence: 0.91, tagDetail: "Force buy T strany – prohrán", bombPlanted: false, bombDefused: false },
    { roundNumber: 6,  winnerSide: "t",  endReason: "elimination", durationSec: 85, ctEconomy: 5200, tEconomy: 5500, ctCash: 5200, tCash: 5500, autoTag: RoundTag.LOST_5V3, tagConfidence: 0.89, tagDetail: "CT ztratili výhodu 5v3", bombPlanted: false, bombDefused: false },
    { roundNumber: 7,  winnerSide: "ct", endReason: "elimination", durationSec: 70, ctEconomy: 5000, tEconomy: 5200, ctCash: 5000, tCash: 5200, autoTag: RoundTag.NO_TRADE, tagConfidence: 0.84, tagDetail: "T hráč zemřel bez výměny za CT stranu", bombPlanted: false, bombDefused: false },
    { roundNumber: 8,  winnerSide: "t",  endReason: "bomb_planted", durationSec: 98, ctEconomy: 4800, tEconomy: 5100, ctCash: 4800, tCash: 5100, autoTag: RoundTag.LATE_ROTATION, tagConfidence: 0.87, tagDetail: "Pozdní rotace CT – bomba zasazena na B", bombPlanted: true, bombSite: "B", bombDefused: false },
    { roundNumber: 9,  winnerSide: "ct", endReason: "elimination", durationSec: 65, ctEconomy: 4200, tEconomy: 3200, ctCash: 4200, tCash: 3200, autoTag: RoundTag.FULL_BUY_WIN, tagConfidence: 0.93, tagDetail: "Full buy CT – výhra", bombPlanted: false, bombDefused: false },
    { roundNumber: 10, winnerSide: "ct", endReason: "elimination", durationSec: 72, ctEconomy: 5400, tEconomy: 5200, ctCash: 5400, tCash: 5200, autoTag: RoundTag.OPENING_DEATH_UNTRADED, tagConfidence: 0.80, tagDetail: "Opening kill T zůstal bez výměny – prohrán info", bombPlanted: false, bombDefused: false },
    { roundNumber: 11, winnerSide: "t",  endReason: "elimination", durationSec: 88, ctEconomy: 3800, tEconomy: 5600, ctCash: 3800, tCash: 5600, autoTag: RoundTag.LOW_UTILITY_USAGE, tagConfidence: 0.78, tagDetail: "CT použili jen 1 granát ze 4 dostupných", bombPlanted: false, bombDefused: false },
    { roundNumber: 12, winnerSide: "ct", endReason: "elimination", durationSec: 95, ctEconomy: 5700, tEconomy: 5500, ctCash: 5700, tCash: 5500, autoTag: RoundTag.FULL_BUY_WIN, tagConfidence: 0.96, tagDetail: "Full buy CT – výhra eliminací", bombPlanted: false, bombDefused: false },
    { roundNumber: 13, winnerSide: "ct", endReason: "time",        durationSec: 115, ctEconomy: 5200, tEconomy: 4800, ctCash: 5200, tCash: 4800, autoTag: RoundTag.FULL_BUY_WIN, tagConfidence: 0.90, tagDetail: "CT vyhrálo na čas (T nevysadili bombu)", bombPlanted: false, bombDefused: false },
    // T polotime
    { roundNumber: 14, winnerSide: "t",  endReason: "elimination", durationSec: 80, ctEconomy: 800, tEconomy: 800, ctCash: 800, tCash: 800, autoTag: RoundTag.PISTOL_WIN, tagConfidence: 0.99, tagDetail: "Pistolové kolo – výhra T strany", bombPlanted: false, bombDefused: false },
    { roundNumber: 15, winnerSide: "t",  endReason: "elimination", durationSec: 60, ctEconomy: 1000, tEconomy: 3200, ctCash: 1000, tCash: 3200, autoTag: RoundTag.ECO_LOSS, tagConfidence: 0.94, tagDetail: "Eko CT strany – prohráno", bombPlanted: false, bombDefused: false },
    { roundNumber: 16, winnerSide: "ct", endReason: "elimination", durationSec: 90, ctEconomy: 4400, tEconomy: 4200, ctCash: 4400, tCash: 4200, autoTag: RoundTag.FULL_BUY_WIN, tagConfidence: 0.92, tagDetail: "Full buy CT – výhra (přehozeno T pistol)", bombPlanted: false, bombDefused: false },
    { roundNumber: 17, winnerSide: "ct", endReason: "bomb_defused", durationSec: 110, ctEconomy: 5100, tEconomy: 5300, ctCash: 5100, tCash: 5300, autoTag: RoundTag.FAILED_RETAKE, tagConfidence: 0.86, tagDetail: "T selhali při retake site A", bombPlanted: true, bombSite: "A", bombDefused: true },
    { roundNumber: 18, winnerSide: "t",  endReason: "bomb_planted", durationSec: 100, ctEconomy: 4800, tEconomy: 5600, ctCash: 4800, tCash: 5600, autoTag: RoundTag.FULL_BUY_LOSS, tagConfidence: 0.88, tagDetail: "CT full buy prohrán – bomba vybuchla", bombPlanted: true, bombSite: "B", bombDefused: false },
    { roundNumber: 19, winnerSide: "ct", endReason: "elimination", durationSec: 75, ctEconomy: 4000, tEconomy: 2800, ctCash: 4000, tCash: 2800, autoTag: RoundTag.FORCE_BUY_LOSS, tagConfidence: 0.89, tagDetail: "T force buy prohrán po rychlé CT agresi", bombPlanted: false, bombDefused: false },
    { roundNumber: 20, winnerSide: "ct", endReason: "elimination", durationSec: 82, ctEconomy: 5500, tEconomy: 5200, ctCash: 5500, tCash: 5200, autoTag: RoundTag.FULL_BUY_WIN, tagConfidence: 0.95, tagDetail: "Full buy CT – výhra", bombPlanted: false, bombDefused: false },
    { roundNumber: 21, winnerSide: "t",  endReason: "bomb_planted", durationSec: 105, ctEconomy: 4900, tEconomy: 5400, ctCash: 4900, tCash: 5400, autoTag: RoundTag.LATE_ROTATION, tagConfidence: 0.91, tagDetail: "CT se otočilo příliš pozdě – A side vyhráno", bombPlanted: true, bombSite: "A", bombDefused: false },
    { roundNumber: 22, winnerSide: "ct", endReason: "elimination", durationSec: 68, ctEconomy: 5800, tEconomy: 5100, ctCash: 5800, tCash: 5100, autoTag: RoundTag.FULL_BUY_WIN, tagConfidence: 0.97, tagDetail: "Dominantní full buy CT – čistá eliminace", bombPlanted: false, bombDefused: false },
  ];

  for (const r of roundsData) {
    await prisma.round.upsert({
      where: { matchId_roundNumber: { matchId: match1.id, roundNumber: r.roundNumber } },
      update: {},
      create: { matchId: match1.id, ...r },
    });
  }
  console.log(`✅ Kola: ${roundsData.length} kol vytvořeno`);

  // Kill eventy pro kolo 6 (lost_5v3)
  const round6 = await prisma.round.findFirst({ where: { matchId: match1.id, roundNumber: 6 } });
  if (round6) {
    const kills6 = [
      { tick: 1200, timeSec: 9.4,  attackerSteamId: "76561198000000001", victimSteamId: "76561198000000011", weapon: "ak47", headshot: true,  attackerX: -380, attackerY: 120, victimX: -200, victimY: 90 },
      { tick: 1560, timeSec: 12.2, attackerSteamId: "76561198000000002", victimSteamId: "76561198000000012", weapon: "awp",  headshot: true,  attackerX: 400, attackerY: -80, victimX: 550, victimY: -60 },
      { tick: 2200, timeSec: 17.2, attackerSteamId: "76561198000000011", victimSteamId: "76561198000000003", weapon: "ak47", headshot: false, attackerX: -100, attackerY: 200, victimX: -180, victimY: 220 },
      { tick: 2900, timeSec: 22.7, attackerSteamId: "76561198000000012", victimSteamId: "76561198000000004", weapon: "m4a1", headshot: false, attackerX: 300, attackerY: 50, victimX: 250, victimY: 80 },
      { tick: 3400, timeSec: 26.6, attackerSteamId: "76561198000000012", victimSteamId: "76561198000000005", weapon: "m4a1", headshot: true,  attackerX: 300, attackerY: 50, victimX: 200, victimY: 40 },
    ];
    for (const k of kills6) {
      await prisma.killEvent.create({ data: { roundId: round6.id, ...k } });
    }
  }

  // ─── Demo 2: Inferno official (pending) ───────────────────────
  const demo2 = await prisma.demo.upsert({
    where: { id: "demo-inferno-01" },
    update: {},
    create: {
      id: "demo-inferno-01",
      filename: "storm_vs_nordic_inferno_2024-05-08.dem",
      originalFilename: "storm_nordic_inferno.dem",
      mapName: "de_inferno",
      matchType: MatchType.OFFICIAL,
      fileSize: 62_000_000,
      storageKey: "uploads/demo-inferno-01.dem",
      status: DemoStatus.PROCESSING,
      teamId: team.id,
      uploadedById: analyst.id,
    },
  });

  await prisma.processingJob.upsert({
    where: { id: "job-demo-inferno-01" },
    update: {},
    create: {
      id: "job-demo-inferno-01",
      demoId: demo2.id,
      status: JobStatus.RUNNING,
      progress: 45,
      workerId: "worker-2",
      startedAt: new Date(),
    },
  });

  // ─── Demo 3: Ancient scrim (error) ────────────────────────────
  const demo3 = await prisma.demo.upsert({
    where: { id: "demo-ancient-01" },
    update: {},
    create: {
      id: "demo-ancient-01",
      filename: "storm_praxi_ancient_2024-04-28.dem",
      originalFilename: "ancient_praxi.dem",
      mapName: "de_ancient",
      matchType: MatchType.PRAXI,
      fileSize: 28_000_000,
      storageKey: "uploads/demo-ancient-01.dem",
      status: DemoStatus.ERROR,
      teamId: team.id,
      uploadedById: owner.id,
    },
  });

  await prisma.processingJob.upsert({
    where: { id: "job-demo-ancient-01" },
    update: {},
    create: {
      id: "job-demo-ancient-01",
      demoId: demo3.id,
      status: JobStatus.FAILED,
      progress: 12,
      errorMsg: "Neočekávaný formát .dem souboru (nepodporovaná verze CS2 buildu 1.39.7)",
      startedAt: new Date("2024-04-28T08:15:00Z"),
      finishedAt: new Date("2024-04-28T08:16:02Z"),
    },
  });

  // ─── Komentáře ────────────────────────────────────────────────
  await prisma.comment.createMany({
    data: [
      {
        body: "V kole 6 jsme ztratili výhodu 5v3 – to musíme rozebrat na tréninku. StormFrost, proč ses stáhl z mid?",
        userId: coach.id,
        demoId: demo1.id,
      },
      {
        body: "Pozdní rotace v kole 8 a 21 je systémový problém – musíme lépe číst T agresivitu na A.",
        userId: analyst.id,
        demoId: demo1.id,
      },
    ],
    skipDuplicates: true,
  });

  // ─── Soupeř ───────────────────────────────────────────────────
  await prisma.opponent.upsert({
    where: { id: "opponent-phantom" },
    update: {},
    create: {
      id: "opponent-phantom",
      name: "Phantom Gaming",
      teamId: team.id,
      notes: "Preferují agresivní T hraní na mid Mirage. AWP na CT bývá na B main.",
    },
  });

  console.log("✅ Demo data, komentáře a soupeři vytvořeni");
  console.log("\n🏁 Seed dokončen!\n");
  console.log("Přihlašovací účty:");
  console.log("  Owner  : martin@storm-esports.cz / heslo123");
  console.log("  Coach  : jana@storm-esports.cz   / heslo123");
  console.log("  Analyst: tomas@storm-esports.cz  / heslo123");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calcZoneControl, MAP_DEFINITIONS } from "@/lib/mapzones/zones";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get("rf_session")?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const roundFilter = searchParams.get("round"); // volitelný filtr na konkrétní kolo

  const match = await prisma.match.findFirst({
    where: { demoId: params.id },
    include: {
      rounds: {
        where: roundFilter ? { roundNumber: parseInt(roundFilter) } : {},
        include: {
          positions: { select: { steamId: true, x: true, y: true, alive: true } },
          players: { select: { steamId: true, side: true } },
        },
      },
    },
  });

  if (!match) return NextResponse.json({ error: "Zápas nenalezen" }, { status: 404 });

  const mapDef = MAP_DEFINITIONS[match.mapName];

  // Agregace pozic přes vybraná kola
  const allPositions: Array<{ steamId: string; x: number; y: number; alive: boolean }> = [];
  const ctSteamIds: Set<string> = new Set();

  for (const round of match.rounds) {
    for (const pos of round.positions) {
      allPositions.push(pos);
    }
    for (const player of round.players) {
      if (player.side === "ct") ctSteamIds.add(player.steamId);
    }
  }

  // Heatmapa – grid 20x20 normalizovaný
  const GRID = 20;
  const heatmapCt: number[][] = Array.from({ length: GRID }, () => Array(GRID).fill(0));
  const heatmapT:  number[][] = Array.from({ length: GRID }, () => Array(GRID).fill(0));

  if (mapDef) {
    const { xMin, xMax, yMin, yMax } = mapDef.worldBounds;
    for (const pos of allPositions) {
      if (!pos.alive) continue;
      const gx = Math.min(GRID - 1, Math.floor(((pos.x - xMin) / (xMax - xMin)) * GRID));
      const gy = Math.min(GRID - 1, GRID - 1 - Math.floor(((pos.y - yMin) / (yMax - yMin)) * GRID));
      if (gx >= 0 && gy >= 0) {
        if (ctSteamIds.has(pos.steamId)) heatmapCt[gy][gx]++;
        else heatmapT[gy][gx]++;
      }
    }
  }

  // Kontrola zón
  const zoneControl = calcZoneControl(allPositions, match.mapName, [...ctSteamIds]);

  return NextResponse.json({
    mapName: match.mapName,
    mapDef: mapDef ?? null,
    heatmapCt,
    heatmapT,
    zoneControl,
    totalPositions: allPositions.length,
  });
}

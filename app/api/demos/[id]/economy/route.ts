import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { analyzeEconomy } from "@/lib/economy/economy-module";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get("rf_session")?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });

  const match = await prisma.match.findFirst({
    where: { demoId: params.id },
    include: {
      rounds: {
        select: {
          roundNumber: true,
          ctEconomy: true,
          tEconomy: true,
          ctCash: true,
          tCash: true,
          winnerSide: true,
          autoTag: true,
        },
        orderBy: { roundNumber: "asc" },
      },
    },
  });

  if (!match) return NextResponse.json({ error: "Zápas nenalezen" }, { status: 404 });

  const analysis = analyzeEconomy(match.rounds);

  return NextResponse.json({
    analysis,
    matchInfo: {
      mapName: match.mapName,
      teamCtName: match.teamCtName,
      teamTName: match.teamTName,
      scoreCt: match.scoreCt,
      scoreT: match.scoreT,
    },
  });
}

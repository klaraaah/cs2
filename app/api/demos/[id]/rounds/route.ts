import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get("rf_session")?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });

  const match = await prisma.match.findFirst({
    where: { demoId: params.id },
  });

  if (!match) return NextResponse.json({ error: "Zápas nenalezen" }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const tagFilter  = searchParams.get("tag");
  const sideFilter = searchParams.get("side");

  const rounds = await prisma.round.findMany({
    where: {
      matchId: match.id,
      ...(tagFilter  ? { autoTag: tagFilter as any } : {}),
      ...(sideFilter ? { winnerSide: sideFilter }    : {}),
    },
    include: {
      players: {
        select: {
          steamId: true,
          playerName: true,
          side: true,
          kills: true,
          deaths: true,
          assists: true,
          damage: true,
          survived: true,
          weaponPrimary: true,
          cashSpent: true,
        },
      },
      _count: { select: { killEvents: true } },
    },
    orderBy: { roundNumber: "asc" },
  });

  return NextResponse.json({ rounds, matchId: match.id });
}

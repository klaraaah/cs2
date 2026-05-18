import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateReport } from "@/lib/report/report-generator";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const token = req.cookies.get("rf_session")?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });

  const demo = await prisma.demo.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      match: {
        include: {
          rounds: {
            orderBy: { roundNumber: "asc" },
          },
        },
      },
      comments: {
        where: { deletedAt: null, roundId: null }, // jen komentáře k demu
        include: { user: { select: { name: true } } },
      },
    },
  });

  if (!demo || !demo.match) {
    return NextResponse.json({ error: "Demo nebo zápas nenalezen" }, { status: 404 });
  }

  // Tým pro report
  const team = await prisma.team.findFirst({
    where: { id: demo.teamId },
  });

  const coachNotes = demo.comments.map((c) => `${c.user.name}: ${c.body}`);

  const reportData = generateReport({
    match: demo.match,
    demo: { matchType: demo.matchType },
    teamName: team?.name ?? "Storm A",
    rounds: demo.match.rounds,
    coachNotes,
  });

  return NextResponse.json({ report: reportData });
}

import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const token = req.cookies.get("rf_session")?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });

  const team = await prisma.team.findFirst({
    where: { organizationId: session.organizationId },
    include: {
      players: { orderBy: { name: "asc" } },
      organization: {
        include: {
          users: {
            where: { deletedAt: null },
            select: { id: true, name: true, email: true, role: true, createdAt: true },
          },
        },
      },
    },
  });

  if (!team) return NextResponse.json({ error: "Tým nenalezen" }, { status: 404 });

  return NextResponse.json({ team });
}

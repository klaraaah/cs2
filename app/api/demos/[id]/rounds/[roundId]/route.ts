import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateRoundSchema, roundParamSchema } from "@/lib/validators";
import { handleApiError, NotFoundError, ForbiddenError, getRequestId } from "@/lib/errors";
import { logger } from "@/lib/logger";

type Params = { params: { id: string; roundId: string } };

export async function GET(req: NextRequest, { params }: Params) {
  const requestId = getRequestId(req);
  try {
    const idCheck = roundParamSchema.safeParse(params);
    if (!idCheck.success) return handleApiError(idCheck.error, requestId);

    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const round = await prisma.round.findUnique({
      where: { id: params.roundId },
      include: {
        players: true,
        killEvents: { orderBy: { tick: "asc" } },
        positions: {
          orderBy: { tick: "asc" },
          take: 500, // Limit – prevence přenosu obřích datasetů
        },
        comments: {
          where: { deletedAt: null },
          include: { user: { select: { name: true, role: true } } },
          orderBy: { createdAt: "desc" },
        },
        match: {
          select: { mapName: true, teamCtName: true, teamTName: true, demoId: true },
        },
      },
    });

    if (!round) throw new NotFoundError("Kolo");

    // Ověř, že kolo patří demu organizace
    if (round.match.demoId !== params.id) throw new ForbiddenError();

    return NextResponse.json({ round }, { headers: { "X-Request-ID": requestId } });

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const requestId = getRequestId(req);
  try {
    const idCheck = roundParamSchema.safeParse(params);
    if (!idCheck.success) return handleApiError(idCheck.error, requestId);

    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    // Jen COACH nebo ANALYST smí přidávat poznámky
    if (!["OWNER", "COACH", "ANALYST"].includes(session.role)) {
      throw new ForbiddenError("Poznámky může přidávat jen Kouč nebo Analytik");
    }

    const body = await req.json().catch(() => ({}));
    const parsed = updateRoundSchema.safeParse(body);
    if (!parsed.success) return handleApiError(parsed.error, requestId);

    const round = await prisma.round.update({
      where: { id: params.roundId },
      data: { notes: parsed.data.notes },
    });

    logger.info("Poznámka ke kolu aktualizována", {
      roundId: params.roundId,
      userId: session.id,
      requestId,
    });

    return NextResponse.json({ round }, { headers: { "X-Request-ID": requestId } });

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

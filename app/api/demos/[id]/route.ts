import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateDemoSchema, cuidParamSchema } from "@/lib/validators";
import { handleApiError, NotFoundError, ForbiddenError, getRequestId } from "@/lib/errors";
import { logger } from "@/lib/logger";

type Params = { params: { id: string } };

// ─── Helper: ověření vlastnictví dema ─────────────────────────
async function getDemoWithOwnerCheck(demoId: string, organizationId: string) {
  const demo = await prisma.demo.findFirst({
    where: { id: demoId, deletedAt: null },
    include: { team: { select: { organizationId: true } } },
  });
  if (!demo) throw new NotFoundError("Demo");
  if (demo.team.organizationId !== organizationId) throw new ForbiddenError();
  return demo;
}

export async function GET(req: NextRequest, { params }: Params) {
  const requestId = getRequestId(req);
  try {
    // Validace ID
    const idCheck = cuidParamSchema.safeParse(params);
    if (!idCheck.success) return handleApiError(idCheck.error, requestId);

    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    await getDemoWithOwnerCheck(params.id, session.organizationId);

    const demo = await prisma.demo.findUnique({
      where: { id: params.id },
      include: {
        uploadedBy: { select: { name: true, role: true } },
        jobs: { orderBy: { createdAt: "desc" }, take: 5 },
        match: {
          include: {
            rounds: {
              select: {
                id: true, roundNumber: true, winnerSide: true, endReason: true,
                durationSec: true, autoTag: true, tagDetail: true,
                ctEconomy: true, tEconomy: true,
                bombPlanted: true, bombSite: true, bombDefused: true,
              },
              orderBy: { roundNumber: "asc" },
            },
          },
        },
        comments: {
          where: { deletedAt: null },
          include: { user: { select: { name: true, role: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return NextResponse.json({ demo }, { headers: { "X-Request-ID": requestId } });

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const requestId = getRequestId(req);
  try {
    const idCheck = cuidParamSchema.safeParse(params);
    if (!idCheck.success) return handleApiError(idCheck.error, requestId);

    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    await getDemoWithOwnerCheck(params.id, session.organizationId);

    const body = await req.json().catch(() => ({}));
    const parsed = updateDemoSchema.safeParse(body);
    if (!parsed.success) return handleApiError(parsed.error, requestId);

    const demo = await prisma.demo.update({
      where: { id: params.id },
      data: parsed.data,
    });

    logger.info("Demo aktualizováno", { demoId: params.id, userId: session.id, requestId });
    return NextResponse.json({ demo }, { headers: { "X-Request-ID": requestId } });

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const requestId = getRequestId(req);
  try {
    const idCheck = cuidParamSchema.safeParse(params);
    if (!idCheck.success) return handleApiError(idCheck.error, requestId);

    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    // Soft delete – jen Owner nebo Coach smí mazat
    const demo = await getDemoWithOwnerCheck(params.id, session.organizationId);
    if (!["OWNER", "COACH"].includes(session.role)) {
      throw new ForbiddenError("Smazat demo může jen Vlastník nebo Kouč");
    }

    await prisma.demo.update({
      where: { id: params.id },
      data: { deletedAt: new Date() },
    });

    logger.info("Demo smazáno (soft delete)", { demoId: params.id, userId: session.id, requestId });
    return NextResponse.json({ ok: true }, { headers: { "X-Request-ID": requestId } });

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

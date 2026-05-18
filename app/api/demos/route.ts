import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DemoStatus, MatchType } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { createDemoSchema, demoQuerySchema, parseQuery } from "@/lib/validators";
import { handleApiError, NotFoundError, getRequestId } from "@/lib/errors";
import { rateLimiter } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

// GET /api/demos
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    // Validace query parametrů
    const queryResult = parseQuery(demoQuerySchema, new URL(req.url).searchParams);
    if (!queryResult.success) {
      return handleApiError(queryResult.error, requestId);
    }
    const { map, type, status, limit, offset } = queryResult.data;

    const team = await prisma.team.findFirst({
      where: { organizationId: session.organizationId },
    });
    if (!team) throw new NotFoundError("Tým");

    const where = {
      teamId: team.id,
      deletedAt: null,
      ...(map    ? { mapName:   map           } : {}),
      ...(type   ? { matchType: type as MatchType } : {}),
      ...(status ? { status:    status as DemoStatus } : {}),
    };

    const [demos, total] = await Promise.all([
      prisma.demo.findMany({
        where,
        include: {
          uploadedBy: { select: { name: true } },
          jobs: { orderBy: { createdAt: "desc" }, take: 1 },
          match: { select: { scoreCt: true, scoreT: true, teamCtName: true, teamTName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.demo.count({ where }),
    ]);

    return NextResponse.json(
      { demos, total, limit, offset },
      { headers: { "X-Request-ID": requestId } }
    );

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

// POST /api/demos
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    // Rate limiting: max 20 uploadů za hodinu per uživatel
    const { limited, remaining } = rateLimiter.check(`upload:${session.id}`, {
      maxRequests: 20,
      windowMs: 60 * 60 * 1000,
    });
    if (limited) {
      return NextResponse.json(
        { error: "Překročen limit nahrávání (20/hod). Zkuste to za hodinu.", code: "RATE_LIMITED" },
        { status: 429, headers: { "X-Request-ID": requestId } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = createDemoSchema.safeParse(body);
    if (!parsed.success) return handleApiError(parsed.error, requestId);

    const { filename, mapName, matchType, fileSize } = parsed.data;

    const team = await prisma.team.findFirst({
      where: { organizationId: session.organizationId },
    });
    if (!team) throw new NotFoundError("Tým");

    const demoId = uuidv4();
    const demo = await prisma.demo.create({
      data: {
        id: demoId,
        filename,
        originalFilename: filename,
        mapName,
        matchType: matchType as MatchType,
        fileSize,
        storageKey: `uploads/${demoId}.dem`,
        status: DemoStatus.PENDING,
        teamId: team.id,
        uploadedById: session.id,
      },
    });

    logger.info("Demo nahráno", { demoId, userId: session.id, mapName, requestId });

    return NextResponse.json(
      { demo },
      { status: 201, headers: { "X-Request-ID": requestId } }
    );

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

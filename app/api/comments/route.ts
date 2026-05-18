import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createCommentSchema } from "@/lib/validators";
import { handleApiError, getRequestId } from "@/lib/errors";
import { rateLimiter } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const token = req.cookies.get("rf_session")?.value;
    const session = token ? await verifyToken(token) : null;
    if (!session) {
      return NextResponse.json({ error: "Nepřihlášen", code: "UNAUTHORIZED" }, { status: 401 });
    }

    // Rate limiting: max 30 komentářů za minutu per user
    const { limited } = rateLimiter.check(`comment:${session.id}`, {
      maxRequests: 30,
      windowMs: 60 * 1000,
    });
    if (limited) {
      return NextResponse.json(
        { error: "Příliš mnoho komentářů. Počkejte chvíli.", code: "RATE_LIMITED" },
        { status: 429, headers: { "X-Request-ID": requestId } }
      );
    }

    const body = await req.json().catch(() => ({}));

    // Zod validace + HTML sanitizace (uvnitř schématu)
    const parsed = createCommentSchema.safeParse(body);
    if (!parsed.success) return handleApiError(parsed.error, requestId);

    const { body: commentBody, demoId, roundId } = parsed.data;

    // Ověření, že demo/kolo patří organizaci
    if (demoId) {
      const demo = await prisma.demo.findFirst({
        where: { id: demoId, team: { organizationId: session.organizationId } },
      });
      if (!demo) {
        return NextResponse.json(
          { error: "Demo nenalezeno nebo přístup odepřen", code: "FORBIDDEN" },
          { status: 403, headers: { "X-Request-ID": requestId } }
        );
      }
    }

    const comment = await prisma.comment.create({
      data: {
        body: commentBody,
        userId: session.id,
        demoId: demoId ?? null,
        roundId: roundId ?? null,
      },
      include: { user: { select: { name: true, role: true } } },
    });

    logger.info("Komentář přidán", { commentId: comment.id, userId: session.id, requestId });

    return NextResponse.json(
      { comment },
      { status: 201, headers: { "X-Request-ID": requestId } }
    );

  } catch (err) {
    return handleApiError(err, requestId);
  }
}

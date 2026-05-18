import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const token = req.cookies.get("rf_session")?.value;
  if (!token) {
    return NextResponse.json({ error: "Nepřihlášen" }, { status: 401 });
  }
  const user = await verifyToken(token);
  if (!user) {
    return NextResponse.json({ error: "Neplatná session" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

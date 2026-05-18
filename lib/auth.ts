/**
 * Autentifikační modul – mock JWT pro MVP
 * V produkci nahradit plnohodnotnou auth (NextAuth.js nebo Lucia Auth).
 */
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "roundforge-dev-tajny-klic-zmenit-v-produkci"
);
const COOKIE_NAME = "rf_session";
const TOKEN_EXPIRY = "7d";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  organizationId: string;
}

// ─── Vytvoření JWT tokenu ──────────────────────────────────────
export async function signToken(payload: SessionUser): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRY)
    .sign(JWT_SECRET);
}

// ─── Ověření JWT tokenu ────────────────────────────────────────
export async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

// ─── Přihlášení uživatele ─────────────────────────────────────
export async function login(
  email: string,
  password: string
): Promise<{ user: SessionUser; token: string } | { error: string }> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.deletedAt) {
    return { error: "Neplatný email nebo heslo" };
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return { error: "Neplatný email nebo heslo" };
  }

  const sessionUser: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId,
  };

  const token = await signToken(sessionUser);
  return { user: sessionUser, token };
}

// ─── Získání aktuální session ze cookie ───────────────────────
export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

// ─── Nastavení session cookie ─────────────────────────────────
export function setSessionCookie(token: string): void {
  const cookieStore = cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 dní
    path: "/",
  });
}

// ─── Smazání session cookie ───────────────────────────────────
export function clearSessionCookie(): void {
  const cookieStore = cookies();
  cookieStore.delete(COOKIE_NAME);
}

// ─── Hash hesla ───────────────────────────────────────────────
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

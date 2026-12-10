// Comptes : pseudo + mot de passe, session dans un cookie signé.
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { sql, ensureSchema } from "./db";

const COOKIE = "melodies_session";
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(s);
};

export const pseudoKey = (p) =>
  String(p || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_.-]+/g, "-");

export const validPseudo = (p) => /^[\p{L}\p{N}_.\- ]{3,20}$/u.test(String(p || "").trim());

export const isAdminKey = (key) => !!process.env.ADMIN_PSEUDO && key === pseudoKey(process.env.ADMIN_PSEUDO);

export async function hashPassword(pw) {
  return bcrypt.hash(pw, 11);
}
export async function checkPassword(pw, hash) {
  return bcrypt.compare(pw, hash);
}

export async function startSession(userId) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

// Renvoie l'utilisateur connecté (ou null).
export async function currentUser() {
  await ensureSchema();
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const [u] = await sql`select id, pseudo, pseudo_key, approved from users where id = ${payload.uid}`;
    if (!u) return null;
    const admin = isAdminKey(u.pseudo_key);
    return { id: u.id, pseudo: u.pseudo, key: u.pseudo_key, approved: u.approved || admin, admin };
  } catch {
    return null;
  }
}

// Petites aides pour les routes.
export const json = (data, status = 200) => Response.json(data, { status });
export const fail = (message, status = 400) => Response.json({ error: message }, { status });

export async function requireMember() {
  const u = await currentUser();
  if (!u) return { error: fail("Connecte-toi d’abord.", 401) };
  if (!u.approved) return { error: fail("Ton accès n’a pas encore été accepté.", 403) };
  return { user: u };
}

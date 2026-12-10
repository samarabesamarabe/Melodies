import { sql, ensureSchema } from "@/lib/db";
import { pseudoKey, checkPassword, startSession, json, fail } from "@/lib/auth";

// Freine les essais répétés (par pseudo, en mémoire du serveur).
const tries = globalThis.__melodiesTries || (globalThis.__melodiesTries = new Map());

export async function POST(req) {
  await ensureSchema();
  const { pseudo, password } = await req.json().catch(() => ({}));
  const key = pseudoKey(pseudo);
  const t = tries.get(key);
  if (t && t.n >= 5 && Date.now() - t.at < 60_000) return fail("Trop d’essais. Patiente une minute.", 429);
  const [u] = await sql`select id, pass_hash from users where pseudo_key = ${key}`;
  const ok = u && typeof password === "string" && (await checkPassword(password, u.pass_hash));
  if (!ok) {
    const n = t && Date.now() - t.at < 60_000 ? t.n + 1 : 1;
    tries.set(key, { n, at: Date.now() });
    return fail("Pseudo ou mot de passe incorrect.", 401);
  }
  tries.delete(key);
  await startSession(u.id);
  return json({ ok: true });
}

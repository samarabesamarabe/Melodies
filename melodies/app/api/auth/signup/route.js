import { sql, ensureSchema } from "@/lib/db";
import { pseudoKey, validPseudo, hashPassword, startSession, isAdminKey, json, fail } from "@/lib/auth";

export async function POST(req) {
  await ensureSchema();
  const { pseudo, password } = await req.json().catch(() => ({}));
  const p = String(pseudo || "").trim();
  if (!validPseudo(p)) return fail("Pseudo : 3 à 20 caractères (lettres, chiffres, espace, . _ -).");
  if (typeof password !== "string" || password.length < 8) return fail("Mot de passe : 8 caractères minimum.");
  if (password.length > 200) return fail("Mot de passe trop long.");
  const key = pseudoKey(p);
  const [exists] = await sql`select 1 from users where pseudo_key = ${key}`;
  if (exists) return fail("Ce pseudo est déjà pris.", 409);
  const hash = await hashPassword(password);
  const [u] = await sql`
    insert into users (pseudo, pseudo_key, pass_hash, approved)
    values (${p}, ${key}, ${hash}, ${isAdminKey(key)})
    on conflict (pseudo_key) do nothing
    returning id`;
  if (!u) return fail("Ce pseudo est déjà pris.", 409);
  await startSession(u.id);
  return json({ ok: true });
}

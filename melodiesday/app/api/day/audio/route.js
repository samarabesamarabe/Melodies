import { sql } from "@/lib/db";
import { requireMember, fail } from "@/lib/auth";
import { puzzle, today, validSlot, isExpired, dz, ensureDay } from "@/lib/day";

// L'extrait audio, servi par le site (le titre n'apparaît nulle part) tant que l'extrait n'a pas été joué.
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureDay();
  const u = new URL(req.url).searchParams;
  const level = Number(u.get("level")), idx = Number(u.get("idx"));
  if (!validSlot(level, idx)) return fail("Extrait inconnu.");
  const day = today();
  const [p] = await sql`select started_at, answered_at from day_plays where user_id = ${user.id} and day = ${day} and level = ${level} and idx = ${idx}`;
  if (p && (p.answered_at || isExpired(p.started_at))) return fail("Extrait déjà joué.", 409);
  const q = (await puzzle(day)).levels[level - 1][idx];
  try {
    const t = await dz(`/track/${q.id}`); // lien d'écoute frais (ceux de Deezer expirent)
    if (!t.preview) throw new Error();
    const r = await fetch(t.preview);
    if (!r.ok) throw new Error();
    const buf = await r.arrayBuffer();
    return new Response(buf, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return fail("Extrait indisponible pour le moment.", 502);
  }
}

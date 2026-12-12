import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { puzzle, today, validSlot, isExpired, dz, ensureDay } from "@/lib/day";

// L'extrait audio, tant qu'il n'a pas été joué.
// ?check=1 : vérifie que l'extrait est disponible (réponse JSON).
// Sinon : redirige le lecteur audio vers l'extrait Deezer, avec un lien frais (ceux de Deezer expirent).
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
  let preview = null;
  try {
    const t = await dz(`/track/${q.id}`);
    preview = t.preview || null;
  } catch {}
  if (!preview) {
    // Plan B : chercher le même titre du même artiste.
    try {
      const s = await dz(`/search/track?q=${encodeURIComponent(`artist:"${q.artist}" track:"${q.short || q.title}"`)}&limit=5`);
      preview = (s.data || []).find((t) => t.preview)?.preview || null;
    } catch {}
  }
  if (!preview) return fail("Extrait indisponible pour le moment.", 502);
  if (u.get("check")) return json({ ok: true });
  return new Response(null, { status: 302, headers: { Location: preview, "Cache-Control": "private, no-store" } });
}

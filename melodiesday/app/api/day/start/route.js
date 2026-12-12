import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { puzzle, today, validSlot, isExpired, ensureDay, EXTRACT_SECONDS, ANSWER_SECONDS } from "@/lib/day";

// Lance le chronomètre d'un extrait (une seule fois par extrait).
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureDay();
  const b = await req.json().catch(() => ({}));
  const level = Number(b.level), idx = Number(b.idx);
  if (!validSlot(level, idx)) return fail("Extrait inconnu.");
  const day = today();
  const P = await puzzle(day);
  const q = P.levels[level - 1][idx];
  const ins = await sql`insert into day_plays (user_id, day, level, idx) values (${user.id}, ${day}, ${level}, ${idx}) on conflict do nothing returning started_at`;
  if (!ins.length) {
    const [p] = await sql`select started_at, answered_at from day_plays where user_id = ${user.id} and day = ${day} and level = ${level} and idx = ${idx}`;
    if (p.answered_at || isExpired(p.started_at)) return fail("Tu as déjà joué cet extrait.", 409);
  }
  return json({ ok: true, offset: q.offset, extract: EXTRACT_SECONDS, seconds: ANSWER_SECONDS });
}

import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { puzzle, today, validSlot, judge, scoreFor, perfectBonus, elapsedOf, isExpired, reveal, ensureDay, PER_LEVEL } from "@/lib/day";

// Réponse à un extrait : vérification côté serveur, points selon la rapidité.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureDay();
  const b = await req.json().catch(() => ({}));
  const level = Number(b.level), idx = Number(b.idx);
  if (!validSlot(level, idx)) return fail("Extrait inconnu.");
  const guess = String(b.guess || "").slice(0, 120);
  const day = today();
  const q = (await puzzle(day)).levels[level - 1][idx];
  const [p] = await sql`select started_at, answered_at from day_plays where user_id = ${user.id} and day = ${day} and level = ${level} and idx = ${idx}`;
  if (!p) return fail("Lance d’abord l’extrait.", 400);
  if (p.answered_at) return fail("Tu as déjà répondu à cet extrait.", 409);
  const elapsed = elapsedOf(p.started_at);
  const late = isExpired(p.started_at);
  const { correct, artistOk } = late ? { correct: false, artistOk: false } : judge(q, guess);
  let points = late ? 0 : scoreFor(level, correct, artistOk, elapsed);
  const upd = await sql`
    update day_plays set answered_at = now(), guess = ${guess}, correct = ${correct}, artist_ok = ${artistOk}, points = ${points}
    where user_id = ${user.id} and day = ${day} and level = ${level} and idx = ${idx} and answered_at is null returning 1`;
  if (!upd.length) return fail("Tu as déjà répondu à cet extrait.", 409);
  // Sans faute sur le niveau : bonus.
  let bonus = 0;
  if (correct) {
    const [{ n }] = await sql`select count(*)::int as n from day_plays where user_id = ${user.id} and day = ${day} and level = ${level} and correct`;
    if (n === PER_LEVEL) {
      bonus = perfectBonus(level);
      await sql`update day_plays set points = points + ${bonus} where user_id = ${user.id} and day = ${day} and level = ${level} and idx = ${idx}`;
      points += bonus;
    }
  }
  return json({ correct, artistOk, points, bonus, late, elapsed: Math.round(elapsed * 10) / 10, reveal: reveal(q) });
}

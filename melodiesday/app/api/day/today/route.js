import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { puzzle, today, LEVELS, PER_LEVEL, ANSWER_SECONDS, EXTRACT_SECONDS, isExpired, reveal, streakOf, ensureDay } from "@/lib/day";

// L'état de la partie du jour pour le joueur : niveaux, extraits joués, points, série.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureDay();
  const day = today();
  let P;
  try { P = await puzzle(day); } catch (e) { return fail(e.message || "Le défi du jour n’est pas prêt, réessaie dans un instant.", 503); }
  const plays = await sql`select level, idx, started_at, answered_at, guess, correct, artist_ok, points from day_plays where user_id = ${user.id} and day = ${day}`;
  const at = (l, i) => plays.find((p) => p.level === l && p.idx === i);
  let total = 0;
  const levels = LEVELS.map((L) => {
    const qs = Array.from({ length: PER_LEVEL }, (_, i) => {
      const p = at(L.level, i);
      if (!p) return { idx: i, state: "new" };
      const done = !!p.answered_at || isExpired(p.started_at);
      if (!done) return { idx: i, state: "started" };
      total += p.points;
      return { idx: i, state: "done", correct: p.correct, artistOk: p.artist_ok, points: p.points, guess: p.guess, timeout: !p.answered_at || (!p.guess && !p.correct), reveal: reveal(P.levels[L.level - 1][i]) };
    });
    return { ...L, questions: qs };
  });
  return json({ day, levels, total, streak: await streakOf(user.id, day), answerSeconds: ANSWER_SECONDS, extractSeconds: EXTRACT_SECONDS, me: { pseudo: user.pseudo } });
}

import { sql } from "@/lib/db";
import { requireMember, json } from "@/lib/auth";
import { today, weekDays, ensureDay } from "@/lib/day";

// Classement : ?period=day|week|all · ?scope=friends|all (amis = les personnes que je suis, plus moi).
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureDay();
  const q = new URL(req.url).searchParams;
  const period = ["day", "week", "all"].includes(q.get("period")) ? q.get("period") : "day";
  const scope = q.get("scope") === "all" ? "all" : "friends";
  const d = today();
  const days = period === "day" ? [d] : period === "week" ? weekDays(d) : null;
  const dayCond = days ? sql`and p.day = any(${days})` : sql``;
  const who = scope === "friends" ? sql`and (p.user_id = ${user.id} or p.user_id in (select followee_id from follows where follower_id = ${user.id}))` : sql``;
  const rows = await sql`
    select u.pseudo, p.user_id, sum(p.points)::int as points, count(*) filter (where p.correct)::int as found, count(*)::int as played
    from day_plays p join users u on u.id = p.user_id
    where u.approved ${dayCond} ${who}
    group by u.pseudo, p.user_id order by points desc, found desc, u.pseudo asc limit 100`;
  return json({ period, scope, rows: rows.map((r, i) => ({ rank: i + 1, pseudo: r.pseudo, points: r.points, found: r.found, played: r.played, me: r.user_id === user.id })) });
}

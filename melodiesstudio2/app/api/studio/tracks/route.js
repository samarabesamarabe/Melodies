import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { ensureStudio, validProject, currentWeek } from "@/lib/studio";

const out = (r) => ({ id: r.id, title: r.title, pseudo: r.pseudo, key: r.pseudo_key, at: new Date(r.created_at).getTime(), challenge: !!r.week, likes: r.likes, liked: r.liked, mine: r.mine });

// ?id= : un son publié (avec son projet) · ?scope=challenge|friends|mine : des listes.
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const q = new URL(req.url).searchParams;
  if (q.get("id")) {
    const id = Number(q.get("id"));
    if (!Number.isInteger(id)) return fail("Son introuvable.", 404);
    const [t] = await sql`select t.id, t.title, t.data, u.pseudo from studio_tracks t join users u on u.id = t.user_id where t.id = ${id}`;
    if (!t) return fail("Son introuvable.", 404);
    return json({ track: t });
  }
  const scope = q.get("scope") || "friends";
  const wk = currentWeek();
  const cols = sql`t.id, t.title, t.week, t.created_at, u.pseudo, u.pseudo_key, t.user_id = ${user.id} as mine,
    (select count(*)::int from studio_likes l where l.track_id = t.id) as likes,
    exists (select 1 from studio_likes l where l.track_id = t.id and l.user_id = ${user.id}) as liked`;
  let rows;
  if (scope === "challenge")
    rows = await sql`select ${cols} from studio_tracks t join users u on u.id = t.user_id where t.week = ${wk.key} order by likes desc, t.created_at asc limit 100`;
  else if (scope === "mine")
    rows = await sql`select ${cols} from studio_tracks t join users u on u.id = t.user_id where t.user_id = ${user.id} order by t.created_at desc limit 100`;
  else
    rows = await sql`select ${cols} from studio_tracks t join users u on u.id = t.user_id
      where t.user_id in (select followee_id from follows where follower_id = ${user.id}) order by t.created_at desc limit 60`;
  return json({ tracks: rows.map(out), challenge: { title: wk.title, rules: wk.rules, ends: wk.ends, week: wk.key } });
}

export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const b = await req.json().catch(() => null);
  if (!b || !validProject(b.data)) return fail("Projet invalide ou trop lourd.");
  const title = String(b.title || "").trim().slice(0, 60) || "Sans titre";
  const [{ n }] = await sql`select count(*)::int as n from studio_tracks where user_id = ${user.id} and created_at > now() - interval '1 day'`;
  if (n >= 20) return fail("Tu as déjà publié 20 sons aujourd’hui : réessaie demain.");
  const week = b.challenge ? currentWeek().key : null;
  const [r] = await sql`insert into studio_tracks (user_id, title, data, week) values (${user.id}, ${title}, ${sql.json({ ...b.data, id: null })}, ${week}) returning id`;
  return json({ id: r.id });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (Number.isInteger(id)) await sql`delete from studio_tracks where id = ${id} and (user_id = ${user.id} or ${user.admin})`;
  return json({ ok: true });
}

import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { itemOut, logOut } from "@/lib/rows";

// Journal + watchlist d'un membre : le sien, ou celui d'un ami qu'on a ajouté.
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const key = new URL(req.url).searchParams.get("user");
  let target = { id: user.id, pseudo: user.pseudo, key: user.key };
  if (key && key !== user.key) {
    const [t] = await sql`select id, pseudo, pseudo_key from users where pseudo_key = ${key}`;
    if (!t) return fail("Membre introuvable.", 404);
    const [f] = await sql`select 1 from follows where follower_id = ${user.id} and followee_id = ${t.id}`;
    if (!f) return fail("Ajoute ce membre en ami pour voir son journal.", 403);
    target = { id: t.id, pseudo: t.pseudo, key: t.pseudo_key };
  }
  const logs = await sql`
    select l.id as log_id, l.listened_on, l.rating, l.liked, l.review, i.*
    from logs l join items i on i.id = l.item_id
    where l.user_id = ${target.id}
    order by l.listened_on desc, l.id desc
    limit 2000`;
  const watch = await sql`
    select i.* from watch w join items i on i.id = w.item_id
    where w.user_id = ${target.id} order by w.created_at desc limit 1000`;
  return json({ pseudo: target.pseudo, key: target.key, mine: target.id === user.id, logs: logs.map(logOut), watch: watch.map(itemOut) });
}

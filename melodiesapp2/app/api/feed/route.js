import { sql } from "@/lib/db";
import { requireMember, json } from "@/lib/auth";
import { logOut } from "@/lib/rows";

// Dernières écoutes des amis.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  const rows = await sql`
    select l.id as log_id, l.listened_on, l.rating, l.liked, l.review, u.pseudo as by_pseudo, u.pseudo_key as by_key, i.*
    from logs l join users u on u.id = l.user_id join items i on i.id = l.item_id
    where l.user_id in (select followee_id from follows where follower_id = ${user.id})
    order by l.created_at desc limit 30`;
  return json({ feed: rows.map((r) => ({ ...logOut(r), by: { pseudo: r.by_pseudo, key: r.by_key } })) });
}

import { sql } from "@/lib/db";
import { requireMember, pseudoKey, json, fail } from "@/lib/auth";
import { logOut } from "@/lib/rows";

// Liste des amis ajoutés, avec leurs dernières écoutes.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  const friends = await sql`
    select u.id, u.pseudo, u.pseudo_key, u.bio, u.avatar is not null as has_av, u.avatar_v,
      (select count(*)::int from logs where user_id = u.id) as n,
      (select count(*)::int from watch where user_id = u.id) as w,
      exists (select 1 from follows b where b.follower_id = u.id and b.followee_id = ${user.id}) as mutual
    from follows f join users u on u.id = f.followee_id
    where f.follower_id = ${user.id}
    order by f.created_at desc`;
  const out = [];
  for (const f of friends) {
    const recent = await sql`
      select l.id as log_id, l.listened_on, l.rating, l.liked, l.review, i.*
      from logs l join items i on i.id = l.item_id
      where l.user_id = ${f.id} order by l.listened_on desc, l.id desc limit 6`;
    out.push({ pseudo: f.pseudo, key: f.pseudo_key, bio: f.bio || "", av: f.has_av ? f.avatar_v || 1 : 0, n: f.n, w: f.w, mutual: f.mutual, recent: recent.map(logOut) });
  }
  return json({ friends: out });
}

// Ajouter un ami par son pseudo.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const { pseudo } = await req.json().catch(() => ({}));
  const key = pseudoKey(pseudo);
  if (!key) return fail("Indique un pseudo.");
  if (key === user.key) return fail("C’est toi !");
  const [t] = await sql`select id from users where pseudo_key = ${key}`;
  if (!t) return fail("Aucun membre avec ce pseudo.", 404);
  await sql`insert into follows (follower_id, followee_id) values (${user.id}, ${t.id}) on conflict do nothing`;
  return json({ ok: true });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const key = new URL(req.url).searchParams.get("key");
  await sql`
    delete from follows f using users u
    where f.followee_id = u.id and f.follower_id = ${user.id} and u.pseudo_key = ${key}`;
  return json({ ok: true });
}

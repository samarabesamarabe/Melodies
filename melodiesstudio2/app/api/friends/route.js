import { sql } from "@/lib/db";
import { requireMember, pseudoKey, json, fail } from "@/lib/auth";

// Amis : les mêmes que sur Melodies (table follows partagée).
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  const rows = await sql`
    select u.pseudo, u.pseudo_key from follows f join users u on u.id = f.followee_id
    where f.follower_id = ${user.id} order by f.created_at desc`;
  return json({ friends: rows.map((r) => ({ pseudo: r.pseudo, key: r.pseudo_key })) });
}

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

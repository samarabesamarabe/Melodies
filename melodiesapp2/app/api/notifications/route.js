import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";

// Les personnes qui t'ont ajouté en ami et à qui tu n'as pas encore répondu.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  // Si on suit déjà la personne, la notification n'a plus lieu d'être.
  await sql`
    update follows f set seen = true
    where f.followee_id = ${user.id} and not f.seen
      and exists (select 1 from follows b where b.follower_id = ${user.id} and b.followee_id = f.follower_id)`;
  const rows = await sql`
    select u.pseudo, u.pseudo_key, f.created_at
    from follows f join users u on u.id = f.follower_id
    where f.followee_id = ${user.id} and not f.seen
    order by f.created_at desc`;
  return json({ requests: rows.map((r) => ({ pseudo: r.pseudo, key: r.pseudo_key, at: r.created_at })) });
}

// Répondre : suivre en retour, ou ignorer.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const { key, action } = await req.json().catch(() => ({}));
  const [t] = await sql`select id from users where pseudo_key = ${String(key || "")}`;
  if (!t) return fail("Membre introuvable.", 404);
  if (action === "follow") {
    await sql`insert into follows (follower_id, followee_id) values (${user.id}, ${t.id}) on conflict do nothing`;
  }
  await sql`update follows set seen = true where follower_id = ${t.id} and followee_id = ${user.id}`;
  return json({ ok: true });
}

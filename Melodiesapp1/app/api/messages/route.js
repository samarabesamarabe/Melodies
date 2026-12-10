import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { upsertItem } from "@/lib/deezer";
import { itemOut } from "@/lib/rows";

// Sans paramètre : liste des conversations. ?with=clé : fil avec ce membre (marqué comme lu).
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const withKey = new URL(req.url).searchParams.get("with");
  if (!withKey) {
    const rows = await sql`
      with pairs as (
        select case when from_id = ${user.id} then to_id else from_id end as other, max(created_at) as last,
          count(*) filter (where to_id = ${user.id} and read_at is null)::int as unread
        from messages where from_id = ${user.id} or to_id = ${user.id}
        group by 1
      )
      select u.pseudo, u.pseudo_key, u.avatar is not null as has_av, u.avatar_v, p.last, p.unread,
        (select coalesce(nullif(m.body, ''), '♪ ' || i.title) from messages m left join items i on i.id = m.item_id
          where (m.from_id = ${user.id} and m.to_id = u.id) or (m.from_id = u.id and m.to_id = ${user.id})
          order by m.created_at desc limit 1) as preview
      from pairs p join users u on u.id = p.other
      order by p.last desc`;
    const unread = rows.reduce((s, r) => s + r.unread, 0);
    return json({
      unread,
      threads: rows.map((r) => ({ pseudo: r.pseudo, key: r.pseudo_key, av: r.has_av ? r.avatar_v || 1 : 0, last: r.last, unread: r.unread, preview: r.preview || "" })),
    });
  }
  const [o] = await sql`select id, pseudo, pseudo_key, avatar is not null as has_av, avatar_v from users where pseudo_key = ${withKey}`;
  if (!o) return fail("Membre introuvable.", 404);
  await sql`update messages set read_at = now() where to_id = ${user.id} and from_id = ${o.id} and read_at is null`;
  const rows = await sql`
    select m.id as msg_id, m.from_id, m.body, m.created_at as msg_at, i.*
    from messages m left join items i on i.id = m.item_id
    where (m.from_id = ${user.id} and m.to_id = ${o.id}) or (m.from_id = ${o.id} and m.to_id = ${user.id})
    order by m.created_at asc limit 500`;
  const [f] = await sql`select 1 from follows where follower_id = ${user.id} and followee_id = ${o.id}`;
  return json({
    other: { pseudo: o.pseudo, key: o.pseudo_key, av: o.has_av ? o.avatar_v || 1 : 0 },
    canWrite: !!f,
    messages: rows.map((r) => ({ id: r.msg_id, mine: r.from_id === user.id, body: r.body, at: r.msg_at, item: r.kind ? itemOut(r) : null })),
  });
}

// Envoyer un message (texte et/ou œuvre) à quelqu'un qu'on a ajouté en ami.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  const body = String(b.body || "").trim().slice(0, 2000);
  if (!body && !b.item) return fail("Écris un message ou joins une œuvre.");
  const [t] = await sql`select id from users where pseudo_key = ${String(b.to || "")}`;
  if (!t || t.id === user.id) return fail("Destinataire introuvable.", 404);
  const [f] = await sql`select 1 from follows where follower_id = ${user.id} and followee_id = ${t.id}`;
  if (!f) return fail("Ajoute d’abord ce membre en ami pour lui écrire.", 403);
  let itemId = null;
  if (b.item) {
    try { itemId = await upsertItem(b.item); } catch { return fail("Œuvre invalide."); }
  }
  await sql`insert into messages (from_id, to_id, item_id, body) values (${user.id}, ${t.id}, ${itemId}, ${body})`;
  return json({ ok: true });
}

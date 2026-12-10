import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { upsertItem } from "@/lib/deezer";
import { itemOut } from "@/lib/rows";

const recoOut = (r) => ({
  id: r.reco_id,
  note: r.note || "",
  at: r.reco_at,
  by: { pseudo: r.by_pseudo, key: r.by_key, av: r.by_has_av ? r.by_av || 1 : 0 },
  item: itemOut(r),
});

// ?scope=friends : recos des personnes que je suis ; ?user=clé : recos d'un membre (moi, ou quelqu'un que je suis).
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const sp = new URL(req.url).searchParams;
  let rows;
  if (sp.get("scope") === "friends") {
    rows = await sql`
      select r.id as reco_id, r.note, r.created_at as reco_at, u.pseudo as by_pseudo, u.pseudo_key as by_key,
        u.avatar is not null as by_has_av, u.avatar_v as by_av, i.*
      from recos r join users u on u.id = r.user_id join items i on i.id = r.item_id
      where r.user_id in (select followee_id from follows where follower_id = ${user.id})
      order by r.created_at desc limit 60`;
  } else {
    const key = sp.get("user") || user.key;
    const [t] = await sql`select id from users where pseudo_key = ${key}`;
    if (!t) return fail("Membre introuvable.", 404);
    if (t.id !== user.id) {
      const [f] = await sql`select 1 from follows where follower_id = ${user.id} and followee_id = ${t.id}`;
      if (!f) return fail("Ajoute ce membre en ami pour voir ses recommandations.", 403);
    }
    rows = await sql`
      select r.id as reco_id, r.note, r.created_at as reco_at, u.pseudo as by_pseudo, u.pseudo_key as by_key,
        u.avatar is not null as by_has_av, u.avatar_v as by_av, i.*
      from recos r join users u on u.id = r.user_id join items i on i.id = r.item_id
      where r.user_id = ${t.id} order by r.created_at desc limit 200`;
  }
  return json({ recos: rows.map(recoOut) });
}

// Recommander une œuvre : sur son profil (public) et/ou en message à certains amis.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  const note = String(b.note || "").replace(/\s+/g, " ").trim().slice(0, 280);
  const to = Array.isArray(b.to) ? b.to.map(String).slice(0, 50) : [];
  if (!b.public && !to.length) return fail("Choisis où envoyer ta recommandation.");
  let itemId;
  try {
    itemId = await upsertItem(b.item || {});
  } catch {
    return fail("Œuvre invalide.");
  }
  if (b.public) {
    const [dup] = await sql`select id from recos where user_id = ${user.id} and item_id = ${itemId}`;
    if (dup) await sql`update recos set note = ${note}, created_at = now() where id = ${dup.id}`;
    else await sql`insert into recos (user_id, item_id, note) values (${user.id}, ${itemId}, ${note})`;
  }
  let sent = 0;
  if (to.length) {
    const targets = await sql`
      select u.id from users u
      where u.pseudo_key in ${sql(to)} and u.id <> ${user.id}
        and exists (select 1 from follows f where f.follower_id = ${user.id} and f.followee_id = u.id)`;
    for (const t of targets) {
      await sql`insert into messages (from_id, to_id, item_id, body) values (${user.id}, ${t.id}, ${itemId}, ${note})`;
      sent++;
    }
  }
  return json({ ok: true, sent });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  await sql`delete from recos where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true });
}

import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { upsertItem } from "@/lib/deezer";

export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  let itemId;
  try {
    itemId = await upsertItem(b.item || {});
  } catch {
    return fail("Œuvre invalide.");
  }
  await sql`insert into watch (user_id, item_id) values (${user.id}, ${itemId}) on conflict do nothing`;
  return json({ ok: true });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const sp = new URL(req.url).searchParams;
  const kind = sp.get("kind") === "titre" ? "titre" : "album";
  const id = Number(sp.get("id"));
  if (!Number.isFinite(id)) return fail("Œuvre inconnue.", 404);
  await sql`
    delete from watch w using items i
    where w.item_id = i.id and w.user_id = ${user.id} and i.kind = ${kind} and i.deezer_id = ${id}`;
  return json({ ok: true });
}

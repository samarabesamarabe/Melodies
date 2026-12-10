import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { upsertItem } from "@/lib/deezer";

// Enregistrer une écoute.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : null;
  if (!date) return fail("Date invalide.");
  const rating = Math.max(0, Math.min(5, Math.round(Number(b.rating || 0) * 2) / 2));
  if (b.item?.kind === "artiste") return fail("On note un album ou une chanson, pas un artiste.");
  let itemId;
  try {
    itemId = await upsertItem(b.item || {});
  } catch {
    return fail("Œuvre invalide.");
  }
  const review = String(b.review || "").slice(0, 5000);
  const [row] = await sql`
    insert into logs (user_id, item_id, listened_on, rating, liked, review)
    values (${user.id}, ${itemId}, ${date}, ${rating}, ${!!b.liked}, ${review})
    returning id`;
  // Une écoute enregistrée sort de la watchlist.
  await sql`delete from watch where user_id = ${user.id} and item_id = ${itemId}`;
  return json({ ok: true, id: row.id });
}

// Modifier une de ses écoutes (date, note, coup de cœur, critique).
export async function PATCH(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  const id = Number(b.id);
  if (!Number.isFinite(id)) return fail("Écoute inconnue.", 404);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : null;
  if (!date) return fail("Date invalide.");
  const rating = Math.max(0, Math.min(5, Math.round(Number(b.rating || 0) * 2) / 2));
  const review = String(b.review || "").slice(0, 5000);
  const rows = await sql`
    update logs set listened_on = ${date}, rating = ${rating}, liked = ${!!b.liked}, review = ${review}
    where id = ${id} and user_id = ${user.id} returning id`;
  if (!rows.length) return fail("Écoute introuvable.", 404);
  return json({ ok: true });
}

// Supprimer une de ses écoutes.
export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isFinite(id)) return fail("Écoute inconnue.", 404);
  await sql`delete from logs where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true });
}

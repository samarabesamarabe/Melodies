import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { detail } from "@/lib/deezer";

// Fiche d'une œuvre + ce que l'utilisateur en a déjà fait.
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const { searchParams } = new URL(req.url);
  const k = searchParams.get("kind");
  const kind = k === "titre" || k === "artiste" ? k : "album";
  const id = Number(searchParams.get("id"));
  if (!Number.isFinite(id)) return fail("Œuvre inconnue.", 404);
  let info = null;
  try {
    info = await detail(kind, id);
  } catch {
    info = null;
  }
  const logs = await sql`
    select l.id, l.listened_on, l.rating, l.liked, l.review
    from logs l join items i on i.id = l.item_id
    where l.user_id = ${user.id} and i.kind = ${kind} and i.deezer_id = ${id}
    order by l.listened_on desc, l.id desc`;
  const [w] = await sql`
    select 1 from watch w join items i on i.id = w.item_id
    where w.user_id = ${user.id} and i.kind = ${kind} and i.deezer_id = ${id}`;
  return json({
    info,
    inWatch: !!w,
    logs: logs.map((l) => ({
      id: l.id,
      date: l.listened_on instanceof Date ? l.listened_on.toISOString().slice(0, 10) : String(l.listened_on).slice(0, 10),
      rating: Number(l.rating) || 0,
      liked: l.liked,
      review: l.review,
    })),
  });
}

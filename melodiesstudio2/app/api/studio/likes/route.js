import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { ensureStudio } from "@/lib/studio";

// Aimer / ne plus aimer un son publié.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const b = await req.json().catch(() => null);
  const id = Number(b?.id);
  if (!Number.isInteger(id)) return fail("Son introuvable.", 404);
  const [t] = await sql`select id from studio_tracks where id = ${id}`;
  if (!t) return fail("Son introuvable.", 404);
  const del = await sql`delete from studio_likes where user_id = ${user.id} and track_id = ${id} returning 1`;
  if (!del.length) await sql`insert into studio_likes (user_id, track_id) values (${user.id}, ${id}) on conflict do nothing`;
  return json({ liked: !del.length });
}

import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { ensureStudio } from "@/lib/studio";

// Projets (dossiers) : pour ranger plusieurs morceaux ensemble.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const rows = await sql`select id, name from studio_folders where user_id = ${user.id} order by lower(name)`;
  return json({ folders: rows });
}

// Créer ({name}) ou renommer ({id, name}).
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const b = await req.json().catch(() => null);
  const name = String(b?.name || "").trim().slice(0, 40);
  if (!name) return fail("Donne un nom au projet.");
  if (b.id) {
    await sql`update studio_folders set name = ${name} where id = ${Number(b.id) || 0} and user_id = ${user.id}`;
    return json({ id: Number(b.id) });
  }
  const [{ n }] = await sql`select count(*)::int as n from studio_folders where user_id = ${user.id}`;
  if (n >= 50) return fail("50 projets maximum.");
  const [r] = await sql`insert into studio_folders (user_id, name) values (${user.id}, ${name}) returning id`;
  return json({ id: r.id });
}

// Supprimer un projet : ses morceaux sont gardés, ils passent dans « Sans projet ».
export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (Number.isInteger(id)) await sql`delete from studio_folders where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true });
}

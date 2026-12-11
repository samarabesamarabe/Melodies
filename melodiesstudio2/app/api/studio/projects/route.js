import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { ensureStudio, validProject } from "@/lib/studio";
import { randomBytes } from "crypto";

// Mes projets : liste, ou un projet précis avec ?id=
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const [p] = await sql`select id, name, data from studio_projects where id = ${id} and user_id = ${user.id}`;
    if (!p) return fail("Projet introuvable.", 404);
    return json({ project: p });
  }
  const rows = await sql`select id, name, updated_at from studio_projects where user_id = ${user.id} order by updated_at desc limit 200`;
  return json({ projects: rows.map((r) => ({ id: r.id, name: r.name, at: new Date(r.updated_at).getTime() })) });
}

// Enregistrer (créer ou mettre à jour) un projet.
export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const b = await req.json().catch(() => null);
  if (!b || !validProject(b.data)) return fail("Projet invalide ou trop lourd.");
  const name = String(b.name || "Sans titre").trim().slice(0, 60) || "Sans titre";
  let id = typeof b.id === "string" && /^[a-z0-9]{6,40}$/i.test(b.id) ? b.id : null;
  if (id) {
    const [own] = await sql`select user_id from studio_projects where id = ${id}`;
    if (own && own.user_id !== user.id) id = null; // projet d'un autre (remix) : on en crée un nouveau
  }
  if (!id) {
    const [{ n }] = await sql`select count(*)::int as n from studio_projects where user_id = ${user.id}`;
    if (n >= 200) return fail("Tu as atteint 200 projets : supprimes-en un pour en créer un nouveau.");
    id = "p" + randomBytes(9).toString("hex");
  }
  const data = { ...b.data, id };
  await sql`
    insert into studio_projects (id, user_id, name, data, updated_at)
    values (${id}, ${user.id}, ${name}, ${sql.json(data)}, now())
    on conflict (id) do update set name = excluded.name, data = excluded.data, updated_at = now()`;
  return json({ id });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const id = new URL(req.url).searchParams.get("id") || "";
  await sql`delete from studio_projects where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true });
}

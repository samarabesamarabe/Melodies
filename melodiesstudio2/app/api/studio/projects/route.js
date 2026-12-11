import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { ensureStudio, validProject } from "@/lib/studio";
import { randomBytes } from "crypto";

// Un dossier ne peut être utilisé que par son propriétaire.
async function ownFolder(userId, f) {
  const id = Number(f);
  if (!f || !Number.isInteger(id)) return null;
  const [r] = await sql`select id from studio_folders where id = ${id} and user_id = ${userId}`;
  return r ? r.id : null;
}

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
  const rows = await sql`select id, name, folder_id, updated_at from studio_projects where user_id = ${user.id} order by updated_at desc limit 200`;
  return json({ projects: rows.map((r) => ({ id: r.id, name: r.name, folder: r.folder_id, at: new Date(r.updated_at).getTime() })) });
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
    if (n >= 200) return fail("Tu as atteint 200 morceaux : supprimes-en un pour en créer un nouveau.");
    id = "p" + randomBytes(9).toString("hex");
  }
  const folder = await ownFolder(user.id, b.folder);
  const data = { ...b.data, id, folder };
  await sql`
    insert into studio_projects (id, user_id, name, data, folder_id, updated_at)
    values (${id}, ${user.id}, ${name}, ${sql.json(data)}, ${folder}, now())
    on conflict (id) do update set name = excluded.name, data = excluded.data, folder_id = excluded.folder_id, updated_at = now()`;
  return json({ id, folder });
}

// Ranger un morceau dans un projet (dossier), ou le sortir (folder: null).
export async function PATCH(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const b = await req.json().catch(() => null);
  const id = String(b?.id || "");
  const folder = await ownFolder(user.id, b?.folder);
  const [p] = await sql`select data from studio_projects where id = ${id} and user_id = ${user.id}`;
  if (!p) return fail("Morceau introuvable.", 404);
  await sql`update studio_projects set folder_id = ${folder}, data = ${sql.json({ ...p.data, folder })} where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true, folder });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const id = new URL(req.url).searchParams.get("id") || "";
  await sql`delete from studio_projects where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true });
}

import { sql } from "@/lib/db";
import { currentUser, isAdminKey, json, fail } from "@/lib/auth";

// Réservé au propriétaire (ADMIN_PSEUDO) : voir les comptes et accepter les demandes.
async function admin() {
  const u = await currentUser();
  return u && u.admin ? u : null;
}

export async function GET() {
  if (!(await admin())) return fail("Réservé au propriétaire.", 403);
  const users = await sql`select id, pseudo, pseudo_key, approved, created_at from users order by approved asc, created_at desc`;
  return json({
    users: users
      .filter((u) => !isAdminKey(u.pseudo_key))
      .map((u) => ({ id: u.id, pseudo: u.pseudo, approved: u.approved, created: u.created_at })),
  });
}

export async function POST(req) {
  if (!(await admin())) return fail("Réservé au propriétaire.", 403);
  const { id, approved, remove } = await req.json().catch(() => ({}));
  if (remove) {
    await sql`delete from users where id = ${Number(id)}`;
    return json({ ok: true });
  }
  await sql`update users set approved = ${!!approved} where id = ${Number(id)}`;
  return json({ ok: true });
}

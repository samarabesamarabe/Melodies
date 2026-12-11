import { sql } from "@/lib/db";
import { requireMember, currentUser, json, fail } from "@/lib/auth";
import { ensureStudio } from "@/lib/studio";

const MAX = 3 * 1024 * 1024; // 3 Mo par son
const QUOTA = 40; // sons importés par membre
const MIMES = /^audio\/(wav|x-wav|wave|mpeg|mp3|mp4|x-m4a|aac|ogg|webm|aiff|x-aiff|flac)$/;
const url = (id) => `/api/studio/samples?file=${id}`;

// ?file=ID : le son lui-même (pour tous les membres, afin d'écouter et remixer les sons partagés).
// Sinon : la liste de mes sons importés.
export async function GET(req) {
  const file = new URL(req.url).searchParams.get("file");
  if (file) {
    const me = await currentUser();
    if (!me || !me.approved) return new Response(null, { status: 401 });
    await ensureStudio();
    const id = Number(file);
    if (!Number.isInteger(id)) return new Response(null, { status: 404 });
    const [s] = await sql`select mime, bytes from studio_samples where id = ${id}`;
    if (!s) return new Response(null, { status: 404 });
    return new Response(s.bytes, { headers: { "Content-Type": s.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  }
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const rows = await sql`select id, name from studio_samples where user_id = ${user.id} order by created_at desc`;
  return json({ samples: rows.map((r) => ({ id: r.id, name: r.name, url: url(r.id) })) });
}

export async function POST(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const b = await req.json().catch(() => null);
  const mime = String(b?.mime || "").toLowerCase();
  if (!b || typeof b.data !== "string" || !MIMES.test(mime)) return fail("Format audio non pris en charge.");
  const bytes = Buffer.from(b.data, "base64");
  if (!bytes.length) return fail("Fichier vide.");
  if (bytes.length > MAX) return fail("Fichier trop lourd (3 Mo maximum).");
  const [{ n }] = await sql`select count(*)::int as n from studio_samples where user_id = ${user.id}`;
  if (n >= QUOTA) return fail(`Tu as déjà importé ${QUOTA} sons : supprimes-en un d’abord.`);
  const name = String(b.name || "Mon son").trim().slice(0, 40) || "Mon son";
  const [r] = await sql`insert into studio_samples (user_id, name, mime, bytes, size) values (${user.id}, ${name}, ${mime}, ${bytes}, ${bytes.length}) returning id`;
  return json({ id: r.id, url: url(r.id) });
}

export async function DELETE(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  await ensureStudio();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (Number.isInteger(id)) await sql`delete from studio_samples where id = ${id} and user_id = ${user.id}`;
  return json({ ok: true });
}

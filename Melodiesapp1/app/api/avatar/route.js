import { sql, ensureSchema } from "@/lib/db";
import { currentUser } from "@/lib/auth";

// Photo de profil d'un membre (réservée aux membres acceptés).
export async function GET(req) {
  const me = await currentUser();
  if (!me || !me.approved) return new Response(null, { status: 401 });
  await ensureSchema();
  const key = new URL(req.url).searchParams.get("key") || "";
  const [u] = await sql`select avatar from users where pseudo_key = ${key}`;
  const m = u?.avatar && /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(u.avatar);
  if (!m) return new Response(null, { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=31536000, immutable" },
  });
}

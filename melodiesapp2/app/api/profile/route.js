import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { profileOut, cleanTop4 } from "@/lib/profile";

// Son propre profil.
export async function GET() {
  const { user, error } = await requireMember();
  if (error) return error;
  const [u] = await sql`select pseudo, pseudo_key, bio, avatar is not null as has_av, avatar_v, top4, service from users where id = ${user.id}`;
  return json({ profile: { ...profileOut({ ...u, avatar: u.has_av }), service: u.service || "" } });
}

// Modifier sa bio, sa photo ou son Top 4.
export async function PATCH(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  if (typeof b.service === "string") {
    const s = ["deezer", "spotify", "apple", "youtube", ""].includes(b.service) ? b.service : "";
    await sql`update users set service = ${s} where id = ${user.id}`;
  }
  if (typeof b.bio === "string") {
    const bio = b.bio.replace(/\s+/g, " ").trim().slice(0, 160);
    await sql`update users set bio = ${bio} where id = ${user.id}`;
  }
  if (b.avatar === null) {
    await sql`update users set avatar = null, avatar_v = avatar_v + 1 where id = ${user.id}`;
  } else if (typeof b.avatar === "string") {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.avatar) || b.avatar.length > 300_000)
      return fail("Image refusée : choisis une photo JPEG ou PNG.");
    await sql`update users set avatar = ${b.avatar}, avatar_v = avatar_v + 1 where id = ${user.id}`;
  }
  if (b.top4 !== undefined) {
    const t = cleanTop4(b.top4);
    if (!t) return fail("Top 4 invalide.");
    await sql`update users set top4 = ${sql.json(t)} where id = ${user.id}`;
  }
  return GET();
}

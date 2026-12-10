import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { listenUrl, SERVICES } from "@/lib/listen";

export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const sp = new URL(req.url).searchParams;
  const kind = ["album", "titre", "artiste"].includes(sp.get("kind")) ? sp.get("kind") : "album";
  const id = Number(sp.get("id"));
  if (!Number.isFinite(id)) return fail("Élément inconnu.", 404);
  const [u] = await sql`select service from users where id = ${user.id}`;
  const service = u?.service || "";
  if (!SERVICES[service]) return json({ service: "", url: null });
  const r = await listenUrl(service, kind, id, (sp.get("title") || "").slice(0, 200), (sp.get("artist") || "").slice(0, 200));
  return json({ service, label: SERVICES[service], ...r });
}

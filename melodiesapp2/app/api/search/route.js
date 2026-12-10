import { requireMember, json, fail } from "@/lib/auth";
import { search } from "@/lib/deezer";

export async function GET(req) {
  const { error } = await requireMember();
  if (error) return error;
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 100);
  const type = ["tout", "album", "titre", "artiste"].includes(searchParams.get("type")) ? searchParams.get("type") : "tout";
  if (q.length < 2) return json({ results: [] });
  try {
    return json({ results: await search(q, type) });
  } catch (e) {
    console.error("search", e);
    return fail("La recherche ne répond pas pour l’instant. Réessaie dans un instant.", 502);
  }
}

import { sql } from "@/lib/db";
import { requireMember, json, fail } from "@/lib/auth";
import { releases, genres, genreAlbums, becauseYouLiked, classics, dailyClassics, rollingStone, RS_URL, parisDay } from "@/lib/deezer";

const DEFAULT_GENRES = ["Pop", "Rap/Hip Hop", "Rock", "Electro"];
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// ?section=foryou (&n= pour « D'autres idées ») | releases | genres | classics | dailyclassics
export async function GET(req) {
  const { user, error } = await requireMember();
  if (error) return error;
  const section = new URL(req.url).searchParams.get("section");
  try {
    if (section === "releases") return json({ items: await releases() });
    if (section === "classics") return json({ items: await classics() });
    if (section === "dailyclassics") return json({ items: await dailyClassics() });
    if (section === "rollingstone") return json({ items: await rollingStone(), url: RS_URL });
    if (section === "foryou") {
      const fav = await sql`
        select i.artist, sum(case when l.liked then 2 else 0 end + greatest(l.rating - 3, 0))::float as score
        from logs l join items i on i.id = l.item_id
        where l.user_id = ${user.id} and (l.rating >= 4 or l.liked)
        group by i.artist order by score desc, max(l.listened_on) desc limit 10`;
      const done = await sql`select distinct i.deezer_id from logs l join items i on i.id = l.item_id where l.user_id = ${user.id} and i.kind = 'album'`;
      const n = Math.max(0, Math.min(999, Number(new URL(req.url).searchParams.get("n")) || 0));
      const seed = `${parisDay()}:${user.id}:${n}`; // change chaque jour, et à chaque « D'autres idées »
      const groups = fav.length ? await becauseYouLiked(fav.map((f) => f.artist), done.map((d) => d.deezer_id), seed) : [];
      return json({ groups, needRatings: !fav.length });
    }
    if (section === "genres") {
      const mine = await sql`
        select i.genre, count(*)::int as n from logs l join items i on i.id = l.item_id
        where l.user_id = ${user.id} and i.genre is not null and (l.rating >= 3 or l.liked or l.rating = 0)
        group by i.genre order by n desc limit 3`;
      const all = await genres();
      const wanted = mine.length ? mine.map((m) => m.genre) : DEFAULT_GENRES;
      const picked = [];
      for (const w of wanted) {
        const g = all.find((x) => norm(x.name) === norm(w)) || all.find((x) => norm(x.name).includes(norm(w)) || norm(w).includes(norm(x.name)));
        if (g && !picked.some((p) => p.id === g.id)) picked.push(g);
      }
      for (const d of DEFAULT_GENRES) {
        if (picked.length >= 3) break;
        const g = all.find((x) => norm(x.name) === norm(d));
        if (g && !picked.some((p) => p.id === g.id)) picked.push(g);
      }
      const rows = await Promise.all(picked.slice(0, 4).map(async (g) => ({ name: g.name, items: await genreAlbums(g.id).catch(() => []) })));
      return json({ rows: rows.filter((r) => r.items.length), fromTaste: mine.length > 0 });
    }
    return fail("Section inconnue.", 404);
  } catch {
    return fail("Découvertes indisponibles pour l’instant.", 502);
  }
}

// Catalogue musical : l'API publique de Deezer (sans clé), avec les vraies pochettes.
import { sql } from "./db";

const API = process.env.DEEZER_API_URL || "https://api.deezer.com";

async function dz(path) {
  const r = await fetch(API + path, { next: { revalidate: 3600 } });
  if (!r.ok) throw new Error("Deezer indisponible");
  const d = await r.json();
  if (d && d.error) throw new Error("Deezer : " + (d.error.message || "erreur"));
  return d;
}

const yearOf = (s) => (s && /^\d{4}/.test(s) ? Number(s.slice(0, 4)) : null);

// Format commun envoyé au navigateur.
export const fromAlbum = (a) => ({
  kind: "album",
  deezerId: a.id,
  title: a.title,
  artist: a.artist?.name || "",
  year: yearOf(a.release_date),
  genre: a.genres?.data?.[0]?.name || null,
  cover: a.cover_xl || a.cover_big || a.cover_medium || null,
});
export const fromTrack = (t) => ({
  kind: "titre",
  deezerId: t.id,
  title: t.title,
  artist: t.artist?.name || "",
  year: yearOf(t.release_date || t.album?.release_date),
  genre: null,
  cover: t.album?.cover_xl || t.album?.cover_big || t.album?.cover_medium || null,
  album: t.album?.title || null,
  albumId: t.album?.id || null,
});

export async function search(q, type) {
  const enc = encodeURIComponent(q);
  const out = [];
  if (type !== "titre") {
    const a = await dz(`/search/album?q=${enc}&limit=24`);
    out.push(...(a.data || []).map(fromAlbum));
  }
  if (type !== "album") {
    const t = await dz(`/search/track?q=${enc}&limit=24`);
    out.push(...(t.data || []).map(fromTrack));
  }
  return out;
}

export async function charts() {
  const [a, t] = await Promise.all([dz(`/chart/0/albums?limit=18`), dz(`/chart/0/tracks?limit=12`)]);
  return { albums: (a.data || []).map(fromAlbum), tracks: (t.data || []).map(fromTrack) };
}

export async function detail(kind, id) {
  if (kind === "album") {
    const a = await dz(`/album/${Number(id)}`);
    return { ...fromAlbum(a), tracks: (a.tracks?.data || []).map((t) => t.title).slice(0, 40), label: a.label || null };
  }
  const t = await dz(`/track/${Number(id)}`);
  return { ...fromTrack(t), preview: t.preview || null };
}

// Garde une copie locale de l'œuvre (pour le journal et la watchlist).
export async function upsertItem(it) {
  const kind = it.kind === "titre" ? "titre" : "album";
  const id = Number(it.deezerId);
  if (!Number.isFinite(id) || !it.title || !it.artist) throw new Error("Œuvre invalide");
  const cover = typeof it.cover === "string" && it.cover.startsWith("https://") ? it.cover : null;
  const [row] = await sql`
    insert into items (kind, deezer_id, title, artist, year, genre, cover)
    values (${kind}, ${id}, ${String(it.title).slice(0, 300)}, ${String(it.artist).slice(0, 300)},
            ${it.year ? Number(it.year) : null}, ${it.genre ? String(it.genre).slice(0, 60) : null}, ${cover})
    on conflict (kind, deezer_id) do update set
      title = excluded.title, artist = excluded.artist,
      year = coalesce(excluded.year, items.year), genre = coalesce(excluded.genre, items.genre),
      cover = coalesce(excluded.cover, items.cover)
    returning id`;
  return row.id;
}

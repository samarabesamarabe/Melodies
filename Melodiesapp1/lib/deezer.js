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

export const fromArtist = (a) => ({
  kind: "artiste",
  deezerId: a.id,
  title: a.name,
  artist: a.name,
  year: null,
  genre: null,
  cover: a.picture_xl || a.picture_big || a.picture_medium || null,
});

export async function search(q, type) {
  const enc = encodeURIComponent(q);
  const out = [];
  if (type === "tout" || type === "artiste") {
    const r = await dz(`/search/artist?q=${enc}&limit=12`);
    out.push(...(r.data || []).map(fromArtist));
  }
  if (type === "artiste") return out;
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
  if (kind === "artiste") {
    const [a, albums, top] = await Promise.all([
      dz(`/artist/${Number(id)}`),
      dz(`/artist/${Number(id)}/albums?limit=50`),
      dz(`/artist/${Number(id)}/top?limit=10`),
    ]);
    return {
      ...fromArtist(a),
      fans: a.nb_fan || 0,
      albums: (albums.data || []).map((x) => fromAlbum({ ...x, artist: { name: a.name } })),
      top: (top.data || []).map(fromTrack),
    };
  }
  if (kind === "album") {
    const a = await dz(`/album/${Number(id)}`);
    return { ...fromAlbum(a), tracks: (a.tracks?.data || []).map((t) => t.title).slice(0, 40), label: a.label || null };
  }
  const t = await dz(`/track/${Number(id)}`);
  return { ...fromTrack(t), preview: t.preview || null };
}

// Garde une copie locale de l'œuvre (pour le journal et la watchlist).
export async function upsertItem(it) {
  const kind = ["album", "titre", "artiste"].includes(it.kind) ? it.kind : "album";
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

/* ---------- découvertes ---------- */

// Limite le nombre d'appels simultanés à Deezer.
async function pool(list, n, fn) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length) {
        const k = i++;
        try { out[k] = await fn(list[k]); } catch { out[k] = null; }
      }
    })
  );
  return out;
}

export async function releases() {
  const d = await dz(`/editorial/0/releases?limit=30`);
  return (d.data || []).map(fromAlbum);
}

let genreCache = null;
export async function genres() {
  if (!genreCache) {
    const d = await dz(`/genre`);
    genreCache = (d.data || []).filter((g) => g.id > 0).map((g) => ({ id: g.id, name: g.name }));
  }
  return genreCache;
}

export async function genreAlbums(id) {
  const d = await dz(`/chart/${Number(id)}/albums?limit=20`);
  return (d.data || []).map(fromAlbum);
}

// « Parce que tu as aimé X » : artistes proches de tes artistes préférés, avec leur album le plus écouté.
export async function becauseYouLiked(artistNames, excludeIds) {
  const seen = new Set(excludeIds.map(String));
  const groups = await pool(artistNames.slice(0, 4), 2, async (name) => {
    const s = await dz(`/search/artist?q=${encodeURIComponent(name)}&limit=1`);
    const art = s.data?.[0];
    if (!art) return null;
    const rel = await dz(`/artist/${art.id}/related?limit=8`);
    const related = (rel.data || []).slice(0, 8);
    const tops = await pool(related, 4, async (r) => {
      const t = await dz(`/artist/${r.id}/top?limit=3`);
      return (t.data || []).map((x) => ({ ...fromAlbum({ ...x.album, artist: { name: r.name } }) }));
    });
    const items = [];
    for (const list of tops) {
      const al = (list || []).find((x) => x.deezerId && !seen.has(String(x.deezerId)));
      if (al) { seen.add(String(al.deezerId)); items.push(al); }
    }
    return items.length ? { because: art.name, items } : null;
  });
  return groups.filter(Boolean);
}

// Classiques incontournables (sélection de Melodies), retrouvés dans le catalogue Deezer.
const CLASSICS = [
  ["What's Going On", "Marvin Gaye"], ["Pet Sounds", "The Beach Boys"], ["Blue", "Joni Mitchell"],
  ["Songs in the Key of Life", "Stevie Wonder"], ["Abbey Road", "The Beatles"], ["Nevermind", "Nirvana"],
  ["Rumours", "Fleetwood Mac"], ["Purple Rain", "Prince"], ["The Miseducation of Lauryn Hill", "Lauryn Hill"],
  ["Thriller", "Michael Jackson"], ["The Velvet Underground & Nico", "The Velvet Underground"],
  ["The Dark Side of the Moon", "Pink Floyd"], ["Kind of Blue", "Miles Davis"], ["A Love Supreme", "John Coltrane"],
  ["OK Computer", "Radiohead"], ["To Pimp a Butterfly", "Kendrick Lamar"], ["Exile on Main St.", "The Rolling Stones"],
  ["Highway 61 Revisited", "Bob Dylan"], ["London Calling", "The Clash"], ["Horses", "Patti Smith"],
  ["Hunky Dory", "David Bowie"], ["Remain in Light", "Talking Heads"], ["Illmatic", "Nas"], ["Blonde", "Frank Ocean"],
  ["Back to Black", "Amy Winehouse"], ["Revolver", "The Beatles"], ["Led Zeppelin IV", "Led Zeppelin"],
  ["Born to Run", "Bruce Springsteen"], ["Unknown Pleasures", "Joy Division"], ["Hounds of Love", "Kate Bush"],
  ["Homogenic", "Björk"], ["Discovery", "Daft Punk"], ["Histoire de Melody Nelson", "Serge Gainsbourg"],
  ["Loveless", "My Bloody Valentine"], ["The Queen Is Dead", "The Smiths"], ["Graceland", "Paul Simon"],
  ["Enter the Wu-Tang (36 Chambers)", "Wu-Tang Clan"], ["Funeral", "Arcade Fire"], ["Is This It", "The Strokes"],
  ["Lemonade", "Beyoncé"], ["Kid A", "Radiohead"], ["Pink Moon", "Nick Drake"], ["Grace", "Jeff Buckley"],
  ["Dummy", "Portishead"], ["Blue Lines", "Massive Attack"], ["Channel Orange", "Frank Ocean"],
  ["Madvillainy", "Madvillain"], ["Paranoid", "Black Sabbath"], ["Master of Puppets", "Metallica"],
  ["L'École du micro d'argent", "IAM"],
];
// Les 10 premiers du classement Rolling Stone « The 500 Greatest Albums of All Time » (édition 2020).
export const RS_URL = "https://www.rollingstone.com/music/music-lists/best-albums-of-all-time-1062063/";
const RS_TOP10 = [
  ["What's Going On", "Marvin Gaye"], ["Pet Sounds", "The Beach Boys"], ["Blue", "Joni Mitchell"],
  ["Songs in the Key of Life", "Stevie Wonder"], ["Abbey Road", "The Beatles"], ["Nevermind", "Nirvana"],
  ["Rumours", "Fleetwood Mac"], ["Purple Rain", "Prince"], ["Blood on the Tracks", "Bob Dylan"],
  ["The Miseducation of Lauryn Hill", "Lauryn Hill"],
];
export async function rollingStone() {
  const found = await pool(RS_TOP10, 5, async ([t, a]) => {
    const d = await dz(`/search/album?q=${encodeURIComponent(`artist:"${a}" album:"${t}"`)}&limit=1`);
    let x = d.data?.[0];
    if (!x) {
      const d2 = await dz(`/search/album?q=${encodeURIComponent(`${a} ${t}`)}&limit=1`);
      x = d2.data?.[0];
    }
    return x ? fromAlbum(x) : null;
  });
  return found.map((x, i) => (x ? { ...x, rank: i + 1 } : null)).filter(Boolean);
}

export async function classics() {
  const found = await pool(CLASSICS, 5, async ([t, a]) => {
    const d = await dz(`/search/album?q=${encodeURIComponent(`artist:"${a}" album:"${t}"`)}&limit=1`);
    let x = d.data?.[0];
    if (!x) {
      const d2 = await dz(`/search/album?q=${encodeURIComponent(`${a} ${t}`)}&limit=1`);
      x = d2.data?.[0];
    }
    return x ? fromAlbum(x) : null;
  });
  return found.filter(Boolean);
}

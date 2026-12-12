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

// Hasard reproductible : la même graine donne le même tirage (par jour, et à chaque « D'autres idées »).
function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const parisDay = () => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

// « Parce que tu as aimé X » : artistes proches de tes artistes préférés, qui changent chaque jour
// (et à chaque « D'autres idées ») ; pour chacun, un album choisi parmi ses albums, pas forcément le plus connu.
export async function becauseYouLiked(artistNames, excludeIds, seed = parisDay()) {
  const r = rng(seed);
  const seen = new Set(excludeIds.map(String));
  const chosen = shuffle(artistNames.slice(0, 10), r).slice(0, 4);
  const groups = await pool(chosen, 2, async (name) => {
    const s = await dz(`/search/artist?q=${encodeURIComponent(name)}&limit=1`);
    const art = s.data?.[0];
    if (!art) return null;
    const rel = await dz(`/artist/${art.id}/related?limit=25`);
    const related = shuffle((rel.data || []).slice(0, 25), r).slice(0, 8);
    const tops = await pool(related, 4, async (ra) => {
      const t = await dz(`/artist/${ra.id}/top?limit=15`);
      const albums = [];
      for (const x of t.data || []) {
        if (x.album?.id && !albums.some((a) => a.id === x.album.id)) albums.push(x.album);
      }
      return albums.map((al) => fromAlbum({ ...al, artist: { name: ra.name } }));
    });
    const items = [];
    for (const list of tops) {
      const cands = (list || []).filter((x) => x.deezerId && !seen.has(String(x.deezerId)));
      if (!cands.length) continue;
      // Pas toujours l'album le plus connu : un des suivants quand l'artiste en a plusieurs.
      const al = cands.length > 1 ? cands[1 + Math.floor(r() * Math.min(cands.length - 1, 4))] : cands[0];
      seen.add(String(al.deezerId));
      items.push(al);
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

// Classiques du jour : une sélection de 12 albums qui change chaque jour, tirée d'une grande liste
// (en plus des « Classiques incontournables », qui restent fixes).
const MORE_CLASSICS = [
  ["Electric Ladyland", "The Jimi Hendrix Experience"], ["Are You Experienced", "The Jimi Hendrix Experience"], ["Astral Weeks", "Van Morrison"],
  ["Blonde on Blonde", "Bob Dylan"], ["Blood on the Tracks", "Bob Dylan"], ["Sgt. Pepper's Lonely Hearts Club Band", "The Beatles"],
  ["The White Album", "The Beatles"], ["Let It Bleed", "The Rolling Stones"], ["Sticky Fingers", "The Rolling Stones"],
  ["Who's Next", "The Who"], ["Physical Graffiti", "Led Zeppelin"], ["Wish You Were Here", "Pink Floyd"], ["The Wall", "Pink Floyd"],
  ["The Rise and Fall of Ziggy Stardust", "David Bowie"], ["Low", "David Bowie"], ["Station to Station", "David Bowie"],
  ["Innervisions", "Stevie Wonder"], ["Talking Book", "Stevie Wonder"], ["There's a Riot Goin' On", "Sly & The Family Stone"],
  ["Curtis", "Curtis Mayfield"], ["Superfly", "Curtis Mayfield"], ["Lady Soul", "Aretha Franklin"], ["I Never Loved a Man the Way I Love You", "Aretha Franklin"],
  ["Otis Blue", "Otis Redding"], ["Off the Wall", "Michael Jackson"], ["Let's Get It On", "Marvin Gaye"], ["Maggot Brain", "Funkadelic"],
  ["Mothership Connection", "Parliament"], ["Sign o' the Times", "Prince"], ["Court and Spark", "Joni Mitchell"], ["Harvest", "Neil Young"],
  ["After the Gold Rush", "Neil Young"], ["Bridge over Troubled Water", "Simon & Garfunkel"], ["Tapestry", "Carole King"],
  ["Rumours", "Fleetwood Mac"], ["Born in the U.S.A.", "Bruce Springsteen"], ["Nebraska", "Bruce Springsteen"], ["Horses", "Patti Smith"],
  ["Marquee Moon", "Television"], ["Ramones", "Ramones"], ["Never Mind the Bollocks", "Sex Pistols"], ["The Clash", "The Clash"],
  ["Closer", "Joy Division"], ["Power, Corruption & Lies", "New Order"], ["The Joshua Tree", "U2"], ["Achtung Baby", "U2"],
  ["Disintegration", "The Cure"], ["Doolittle", "Pixies"], ["Surfer Rosa", "Pixies"], ["Daydream Nation", "Sonic Youth"],
  ["In Utero", "Nirvana"], ["Ten", "Pearl Jam"], ["Dirt", "Alice in Chains"], ["Siamese Dream", "The Smashing Pumpkins"],
  ["The Bends", "Radiohead"], ["In Rainbows", "Radiohead"], ["Different Class", "Pulp"], ["Parklife", "Blur"], ["Definitely Maybe", "Oasis"],
  ["The Stone Roses", "The Stone Roses"], ["Screamadelica", "Primal Scream"], ["Mezzanine", "Massive Attack"], ["Dummy", "Portishead"],
  ["Maxinquaye", "Tricky"], ["Homework", "Daft Punk"], ["Moon Safari", "Air"], ["Selected Ambient Works 85–92", "Aphex Twin"],
  ["Music Has the Right to Children", "Boards of Canada"], ["Endtroducing.....", "DJ Shadow"], ["Play", "Moby"], ["Untrue", "Burial"],
  ["Since I Left You", "The Avalanches"], ["Sound of Silver", "LCD Soundsystem"], ["Cross", "Justice"], ["Vespertine", "Björk"],
  ["Post", "Björk"], ["Kid A", "Radiohead"], ["Yankee Hotel Foxtrot", "Wilco"], ["In the Aeroplane Over the Sea", "Neutral Milk Hotel"],
  ["Funeral", "Arcade Fire"], ["For Emma, Forever Ago", "Bon Iver"], ["Merriweather Post Pavilion", "Animal Collective"],
  ["Lonerism", "Tame Impala"], ["Turn on the Bright Lights", "Interpol"], ["Whatever People Say I Am, That's What I'm Not", "Arctic Monkeys"],
  ["Elephant", "The White Stripes"], ["Hail to the Thief", "Radiohead"], ["Kind of Blue", "Miles Davis"], ["Bitches Brew", "Miles Davis"],
  ["Mingus Ah Um", "Charles Mingus"], ["Time Out", "The Dave Brubeck Quartet"], ["Blue Train", "John Coltrane"], ["Giant Steps", "John Coltrane"],
  ["Moanin'", "Art Blakey & The Jazz Messengers"], ["Head Hunters", "Herbie Hancock"], ["Ella and Louis", "Ella Fitzgerald"],
  ["Lady in Satin", "Billie Holiday"], ["Getz/Gilberto", "Stan Getz"], ["Pastel Blues", "Nina Simone"], ["Back to Black", "Amy Winehouse"],
  ["Voodoo", "D'Angelo"], ["Baduizm", "Erykah Badu"], ["CrazySexyCool", "TLC"], ["Confessions", "Usher"], ["Frank", "Amy Winehouse"],
  ["The College Dropout", "Kanye West"], ["My Beautiful Dark Twisted Fantasy", "Kanye West"], ["good kid, m.A.A.d city", "Kendrick Lamar"],
  ["DAMN.", "Kendrick Lamar"], ["Ready to Die", "The Notorious B.I.G."], ["Reasonable Doubt", "Jay-Z"], ["The Blueprint", "Jay-Z"],
  ["The Chronic", "Dr. Dre"], ["Doggystyle", "Snoop Doggy Dogg"], ["It Takes a Nation of Millions to Hold Us Back", "Public Enemy"],
  ["The Low End Theory", "A Tribe Called Quest"], ["Midnight Marauders", "A Tribe Called Quest"], ["3 Feet High and Rising", "De La Soul"],
  ["Aquemini", "OutKast"], ["Stankonia", "OutKast"], ["Mm..Food", "MF DOOM"], ["Donuts", "J Dilla"], ["Liquid Swords", "GZA"],
  ["Paid in Full", "Eric B. & Rakim"], ["The Marshall Mathers LP", "Eminem"], ["Graduation", "Kanye West"], ["Mr. Morale & the Big Steppers", "Kendrick Lamar"],
  ["Mauvais Œil", "Lunatic"], ["Ombre est lumière", "IAM"], ["Paris sous les bombes", "Suprême NTM"], ["Prose Combat", "MC Solaar"],
  ["Opéra Puccino", "Oxmo Puccino"], ["Le Combat continue", "Ideal J"], ["Dans ma bulle", "Diam's"], ["Panthéon", "Booba"],
  ["Feu", "Nekfeu"], ["Batterie faible", "Damso"], ["Une main lave l'autre", "Alpha Wann"], ["Trinity", "Laylow"], ["Deux frères", "PNL"],
  ["Cheese", "Stromae"], ["Brol", "Angèle"], ["L'Homme à tête de chou", "Serge Gainsbourg"], ["Initials B.B.", "Serge Gainsbourg"],
  ["Ne me quitte pas", "Jacques Brel"], ["Les Marquises", "Jacques Brel"], ["Avec le temps", "Léo Ferré"], ["Ballades", "Barbara"],
  ["Georges Brassens", "Georges Brassens"], ["Fantaisie militaire", "Alain Bashung"], ["Osez Joséphine", "Alain Bashung"],
  ["Tostaky", "Noir Désir"], ["666.667 Club", "Noir Désir"], ["Le Paradis blanc", "Michel Berger"], ["Starmania", "Michel Berger"],
  ["Ces gens-là", "Jacques Brel"], ["La Vie en rose", "Édith Piaf"], ["Mylène Farmer", "Ainsi soit je..."], ["Rock'n'Roll Attitude", "Johnny Hallyday"],
  ["Pacific 231", "Daniel Balavoine"], ["Sauver l'amour", "Daniel Balavoine"], ["Clara Luciani", "Sainte-Victoire"], ["Christine and the Queens", "Chaleur humaine"],
  ["Zombie", "Fela Kuti"], ["Talking Timbuktu", "Ali Farka Touré"], ["Buena Vista Social Club", "Buena Vista Social Club"],
  ["Exodus", "Bob Marley & The Wailers"], ["Catch a Fire", "Bob Marley & The Wailers"], ["Legend", "Bob Marley & The Wailers"],
  ["Tropicália ou Panis et Circencis", "Os Mutantes"], ["Clube da Esquina", "Milton Nascimento"], ["Elis & Tom", "Elis Regina"],
  ["Africa Brass", "John Coltrane"], ["Master of Puppets", "Metallica"], ["Paranoid", "Black Sabbath"], ["Reign in Blood", "Slayer"],
  ["The Number of the Beast", "Iron Maiden"], ["Back in Black", "AC/DC"], ["Appetite for Destruction", "Guns N' Roses"],
];
let dailyCache = { day: "", items: null };
export async function dailyClassics() {
  const day = parisDay();
  if (dailyCache.day === day && dailyCache.items) return dailyCache.items;
  const fixed = new Set(CLASSICS.map(([t, a]) => (t + "|" + a).toLowerCase()));
  // Quelques entrées sont écrites « artiste, album » : on les remet dans l'ordre.
  const fix = ([t, a]) => (/^(Mylène Farmer|Clara Luciani|Christine and the Queens)$/.test(t) ? [a, t] : [t, a]);
  const list = MORE_CLASSICS.map(fix).filter(([t, a]) => !fixed.has((t + "|" + a).toLowerCase()));
  const picks = shuffle(list, rng("classiques:" + day)).slice(0, 16);
  const found = await pool(picks, 5, async ([t, a]) => {
    const d = await dz(`/search/album?q=${encodeURIComponent(`artist:"${a}" album:"${t}"`)}&limit=1`);
    let x = d.data?.[0];
    if (!x) {
      const d2 = await dz(`/search/album?q=${encodeURIComponent(`${a} ${t}`)}&limit=1`);
      x = d2.data?.[0];
    }
    return x ? fromAlbum(x) : null;
  });
  const items = found.filter(Boolean).slice(0, 12);
  if (items.length) dailyCache = { day, items };
  return items;
}

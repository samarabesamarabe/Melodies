// Melodies day : le défi musical du jour (3 niveaux de 5 extraits, mêmes extraits pour tout le monde).
// Comptes, amis et accès sont ceux de Melodies : même base de données.
import { sql, ensureSchema } from "./db";

const API = process.env.DEEZER_API_URL || "https://api.deezer.com";
export async function dz(path) {
  const r = await fetch(API + path, { cache: "no-store" });
  if (!r.ok) throw new Error("Catalogue indisponible");
  const d = await r.json();
  if (d && d.error) throw new Error("Catalogue : " + (d.error.message || "erreur"));
  return d;
}

export const LEVELS = [
  { level: 1, name: "Tubes", hint: "Les titres qui tournent en ce moment", base: 100 },
  { level: 2, name: "Connus", hint: "Cinq styles différents : pop, rap, rock, électro, reggae, jazz…", base: 150 },
  { level: 3, name: "Pépites", hint: "Rap indé, classiques et pépites de tous les styles", base: 200 },
];
export const PER_LEVEL = 5;
export const ANSWER_SECONDS = 10;
export const EXTRACT_SECONDS = 5;
const GRACE = 1.5; // chargement et réseau
const LIMIT = ANSWER_SECONDS + 3; // au-delà : temps écoulé

let ready = globalThis.__dayReady;
export function ensureDay() {
  if (!ready) {
    ready = (async () => {
      await ensureSchema();
      await sql`create table if not exists day_puzzles (day text primary key, data jsonb not null, created_at timestamptz not null default now())`;
      await sql`
        create table if not exists day_plays (
          user_id int not null references users(id) on delete cascade,
          day text not null,
          level int not null,
          idx int not null,
          started_at timestamptz not null default now(),
          answered_at timestamptz,
          guess text,
          correct boolean not null default false,
          artist_ok boolean not null default false,
          points int not null default 0,
          primary key (user_id, day, level, idx)
        )`;
      await sql`create index if not exists day_plays_day_idx on day_plays(day)`;
    })().catch((e) => {
      ready = null;
      globalThis.__dayReady = null;
      throw e;
    });
    globalThis.__dayReady = ready;
  }
  return ready;
}

// Jour courant à Paris (AAAA-MM-JJ) et jours de la semaine (lundi → dimanche).
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function weekDays(day = today()) {
  const d = new Date(day + "T12:00:00Z");
  const wd = d.getUTCDay() || 7;
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() - (wd - 1) + i);
    return x.toISOString().slice(0, 10);
  });
}
export function addDays(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Hasard reproductible à partir de la date : le même tirage pour tout le monde.
function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const CLASSICS = [
  ["What's Going On", "Marvin Gaye"], ["Pet Sounds", "The Beach Boys"], ["Songs in the Key of Life", "Stevie Wonder"],
  ["Abbey Road", "The Beatles"], ["Nevermind", "Nirvana"], ["Rumours", "Fleetwood Mac"], ["Purple Rain", "Prince"],
  ["The Miseducation of Lauryn Hill", "Lauryn Hill"], ["Thriller", "Michael Jackson"], ["The Dark Side of the Moon", "Pink Floyd"],
  ["OK Computer", "Radiohead"], ["To Pimp a Butterfly", "Kendrick Lamar"], ["London Calling", "The Clash"],
  ["Hunky Dory", "David Bowie"], ["Remain in Light", "Talking Heads"], ["Back to Black", "Amy Winehouse"],
  ["Led Zeppelin IV", "Led Zeppelin"], ["Born to Run", "Bruce Springsteen"], ["Hounds of Love", "Kate Bush"],
  ["Discovery", "Daft Punk"], ["Histoire de Melody Nelson", "Serge Gainsbourg"], ["The Queen Is Dead", "The Smiths"],
  ["Graceland", "Paul Simon"], ["Is This It", "The Strokes"], ["Lemonade", "Beyoncé"], ["Grace", "Jeff Buckley"],
  ["Blue Lines", "Massive Attack"], ["Channel Orange", "Frank Ocean"], ["Moon Safari", "Air"], ["Racine carrée", "Stromae"],
  ["Back in Black", "AC/DC"], ["Hotel California", "Eagles"], ["Bad", "Michael Jackson"], ["Random Access Memories", "Daft Punk"],
  ["Ces gens-là", "Jacques Brel"], ["La Vie en rose", "Édith Piaf"], ["Ummagumma", "Pink Floyd"], ["Appetite for Destruction", "Guns N' Roses"],
  ["The Joshua Tree", "U2"], ["Parachutes", "Coldplay"], ["(What's the Story) Morning Glory?", "Oasis"], ["Elephant", "The White Stripes"],
  ["Californication", "Red Hot Chili Peppers"], ["Tapestry", "Carole King"], ["Like a Prayer", "Madonna"], ["1999", "Prince"],
  ["Superunknown", "Soundgarden"], ["AM", "Arctic Monkeys"], ["Currents", "Tame Impala"], ["Melodrama", "Lorde"],
  ["L'École du micro d'argent", "IAM"], ["Gentleman 2.0", "Gentleman"], ["Brol", "Angèle"], ["Civilisation", "Orelsan"],
  ["Ipséité", "Damso"], ["Mauvais Ordre", "Lomepal"], ["Dans la légende", "PNL"], ["Paris Combo", "Paris Combo"],
];
// Genres Deezer pour le niveau 2 : un style différent pour chaque extrait.
const GENRES = [
  [132, "Pop"], [116, "Rap"], [152, "Rock"], [106, "Électro"], [165, "R&B"], [113, "Dance"], [85, "Alternatif"],
  [144, "Reggae"], [197, "Latino"], [169, "Soul & funk"], [464, "Metal"], [129, "Jazz"], [2, "Musique africaine"], [466, "Folk"],
];
// Niveau 3 : pépites par style (des artistes moins grand public), dont du rap plus niche, français et américain.
const NICHE = {
  "Rap FR indé": ["Alpha Wann", "Jazzy Bazz", "Laylow", "Luv Resval", "Infinit'", "Josman", "Zamdane", "Prince Waly", "Lala &ce", "Ateyaba",
    "Freeze Corleone", "Népal", "Hugo TSR", "La Fève", "Khali", "Rounhaa", "Dinos", "Isha", "Sopico", "Di-Meh", "Makala", "Slimka",
    "Tengo John", "Caballero & JeanJass", "Lord Esperanza", "Le Juiice", "Zuukou mayzie", "Vladimir Cauchemar", "Doums", "Nekfeu",
    "Krisy", "Youssoupha", "Rim'K", "Lino", "Oxmo Puccino", "Hamza", "Damso", "Lomepal", "Georgio", "Furax Barbarossa"],
  "Rap US indé": ["MF DOOM", "Earl Sweatshirt", "JPEGMAFIA", "Danny Brown", "Freddie Gibbs", "Mach-Hommy", "Westside Gunn", "Billy Woods",
    "Aesop Rock", "Little Simz", "Denzel Curry", "Isaiah Rashad", "Mick Jenkins", "Saba", "Navy Blue", "Pink Siifu", "Ka", "Boldy James",
    "Joey Bada$$", "Smino", "Vince Staples", "Madlib", "Run The Jewels", "Mos Def", "A Tribe Called Quest", "Common", "Noname", "Open Mike Eagle"],
  "Jazz & soul": ["Kamasi Washington", "Thundercat", "Erykah Badu", "Hiatus Kaiyote", "Tom Misch", "Yussef Dayes", "Nubya Garcia", "BADBADNOTGOOD", "Alfa Mist", "Cleo Sol", "Durand Jones & The Indications", "Michael Kiwanuka"],
  "Électro": ["Floating Points", "Four Tet", "Bonobo", "Jon Hopkins", "Caribou", "Burial", "Kavinsky", "Justice", "Rone", "Fred again..", "Jamie xx", "Polo & Pan"],
  "Rock indé": ["King Gizzard & The Lizard Wizard", "Fontaines D.C.", "IDLES", "Khruangbin", "Alvvays", "Mac DeMarco", "Beach House", "Parcels", "Wet Leg", "Black Country, New Road", "La Femme", "Last Train"],
  "Chanson & pop FR": ["Fishbach", "Juliette Armanet", "Bonnie Banane", "Pomme", "Flavien Berger", "Malik Djoudi", "Hervé", "Terrenoire", "Clara Luciani", "November Ultra", "Voyou", "Eddy de Pretto"],
  "Musiques du monde": ["Fela Kuti", "Tinariwen", "Bombino", "Altın Gün", "Ibeyi", "Mulatu Astatke", "Ana Tijoux", "Ali Farka Touré", "Oumou Sangaré", "Seu Jorge", "Bab L' Bluz", "Songhoy Blues"],
  "Reggae & dub": ["Chronixx", "Protoje", "Koffee", "Groundation", "Danakil", "Tiken Jah Fakoly"],
};

const playable = (t) => t && t.id && t.preview && t.readable !== false && t.title;
const slim = (t, extra = {}) => ({
  id: t.id,
  title: t.title,
  short: t.title_short || t.title,
  artist: t.artist?.name || "",
  cover: t.album?.cover_xl || t.album?.cover_big || t.album?.cover_medium || extra.cover || null,
  album: t.album?.title || extra.album || null,
  ...extra.more,
});

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch { out[k] = null; } } }));
  return out;
}

// Le tirage du jour : 3 niveaux de 5 titres, sans doublon ni titre déjà joué ces 45 derniers jours.
async function buildPuzzle(day) {
  const r = rng("melodies-day:" + day);
  const recent = await sql`select data from day_puzzles where day >= ${addDays(day, -45)} and day < ${day}`;
  const used = new Set();
  const usedNames = new Set();
  const key = (t) => (t.artist?.name || t.artist || "").toLowerCase() + "|" + String(t.title_short || t.short || t.title).toLowerCase();
  for (const p of recent) for (const lv of p.data.levels) for (const q of lv) { used.add(String(q.id)); usedNames.add(key(q)); }
  const pick = (cands, n, ex) => {
    const out = [];
    const artists = new Set();
    for (const t of shuffle(cands, r)) {
      if (out.length >= n) break;
      if (!playable(t) || used.has(String(t.id)) || usedNames.has(key(t))) continue;
      const a = (t.artist?.name || "").toLowerCase();
      if (artists.has(a)) continue; // un seul titre par artiste et par niveau
      artists.add(a); used.add(String(t.id)); usedNames.add(key(t)); out.push(t);
    }
    return out;
  };
  // Niveau 1 : le classement du moment.
  const chart = (await dz(`/chart/0/tracks?limit=100`)).data || [];
  const l1 = pick(chart, PER_LEVEL);
  // Niveau 2 : un titre populaire dans 5 styles différents (hors classement du moment).
  const chartIds = new Set(chart.map((t) => String(t.id)));
  const styles = shuffle(GENRES, r).slice(0, 9);
  const gl = await pool(styles, 4, async ([g, name]) => ((await dz(`/chart/${g}/tracks?limit=40`)).data || []).filter((t) => !chartIds.has(String(t.id))).map((t) => ({ ...t, _style: name })));
  const l2 = [];
  for (const lst of gl) { if (l2.length >= PER_LEVEL || !lst) continue; const one = pick(lst.slice(5), 1); if (one[0]) l2.push(one[0]); }
  if (l2.length < PER_LEVEL) l2.push(...pick(gl.flat().filter(Boolean), PER_LEVEL - l2.length));
  // Niveau 3 : pépites de styles différents (toujours du rap plus niche) et un classique.
  const fromArtist = async (name, style) => {
    const a = (await dz(`/search/artist?q=${encodeURIComponent(name)}&limit=1`)).data?.[0];
    if (!a) return [];
    return ((await dz(`/artist/${a.id}/top?limit=8`)).data || []).filter((t) => (t.artist?.name || "").toLowerCase() === a.name.toLowerCase()).map((t) => ({ ...t, _style: style }));
  };
  const nicheStyle = async (style, tries = 4) => {
    const cands = await pool(shuffle(NICHE[style], r).slice(0, tries), 4, (n) => fromArtist(n, style));
    return pick(cands.flat().filter(Boolean), 1)[0] || null;
  };
  const others = shuffle(Object.keys(NICHE).filter((k) => !k.startsWith("Rap")), r);
  const l3 = [];
  for (const st of ["Rap FR indé", "Rap US indé"]) { const t = await nicheStyle(st); if (t) l3.push(t); }
  const albums = shuffle(CLASSICS, r).slice(0, 6);
  const found = await pool(albums, 3, async ([t, a]) => {
    const s = await dz(`/search/album?q=${encodeURIComponent(`artist:"${a}" album:"${t}"`)}&limit=1`);
    const alb = s.data?.[0] || (await dz(`/search/album?q=${encodeURIComponent(`${a} ${t}`)}&limit=1`)).data?.[0];
    if (!alb) return null;
    const tr = ((await dz(`/album/${alb.id}/tracks?limit=50`)).data || []).filter(playable).sort((x, y) => (y.rank || 0) - (x.rank || 0)).slice(0, 4);
    const t1 = tr[Math.floor(r() * tr.length)];
    return t1 ? { ...t1, _style: "Classique", album: t1.album || { title: alb.title, cover_xl: alb.cover_xl, cover_big: alb.cover_big } } : null;
  });
  const classic = pick(found.filter(Boolean), 1)[0];
  if (classic) l3.push(classic);
  for (const st of others) { if (l3.length >= PER_LEVEL) break; const t = await nicheStyle(st); if (t) l3.push(t); }
  const l3s = shuffle(l3, r).slice(0, PER_LEVEL);
  // Si un niveau manque d'extraits (catalogue incomplet), on le complète avec d'autres titres disponibles.
  const spare = [...gl.flat().filter(Boolean), ...chart.slice(20)];
  for (const lv of [l1, l2, l3s]) if (lv.length < PER_LEVEL) lv.push(...pick(spare, PER_LEVEL - lv.length));
  const levels = [l1, l2, l3s].map((lv) => lv.map((t) => slim(t, { more: { offset: 3 + Math.floor(r() * 16), style: t._style || null } })));
  if (levels.some((lv) => lv.length < PER_LEVEL)) throw new Error("Pas assez d’extraits disponibles aujourd’hui.");
  return { levels };
}

const building = new Map();
export async function puzzle(day = today()) {
  await ensureDay();
  const [p] = await sql`select data from day_puzzles where day = ${day}`;
  if (p) return p.data;
  if (!building.has(day)) building.set(day, (async () => {
    const data = await buildPuzzle(day);
    await sql`insert into day_puzzles (day, data) values (${day}, ${sql.json(data)}) on conflict (day) do nothing`;
    const [q] = await sql`select data from day_puzzles where day = ${day}`;
    return q.data;
  })().finally(() => building.delete(day)));
  return building.get(day);
}

// Comparaison tolérante (majuscules, accents, ponctuation, petites fautes de frappe).
export function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ").replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\b(the|le|la|les|l)\b/g, " ").replace(/\s+/g, " ").trim();
}
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const close = (a, b) => {
  if (!a || !b) return false;
  if (a === b) return true;
  const L = Math.max(a.length, b.length);
  const tol = L <= 5 ? 0 : L <= 8 ? 1 : L <= 14 ? 2 : Math.floor(L * 0.18);
  return lev(a, b) <= tol;
};
export function titleVariants(q) {
  const v = new Set();
  for (const t of [q.title, q.short]) {
    if (!t) continue;
    v.add(norm(t));
    v.add(norm(t.replace(/\s*[\(\[].*?[\)\]]/g, "")));
    v.add(norm(t.split(/\s+[-–—]\s+/)[0]));
    v.add(norm(t.replace(/\s*[\(\[].*?[\)\]]/g, "").split(/\s+[-–—]\s+/)[0].split(/\s+(feat|ft)\.?\s+/i)[0]));
  }
  v.delete("");
  return [...v];
}
export function judge(q, guess) {
  const g = norm(guess);
  if (!g) return { correct: false, artistOk: false };
  const artist = norm(q.artist);
  const titles = titleVariants(q);
  const rest = artist && g.includes(artist) ? g.replace(artist, " ").replace(/\s+/g, " ").trim() : g;
  const correct = titles.some((t) => close(g, t) || close(rest, t));
  const artistOk = !correct && !!artist && (close(g, artist) || g.includes(artist));
  return { correct, artistOk };
}

export function scoreFor(level, correct, artistOk, elapsed) {
  const base = LEVELS[level - 1].base;
  if (correct) {
    const remaining = Math.max(0, Math.min(ANSWER_SECONDS, ANSWER_SECONDS - Math.max(0, elapsed - GRACE)));
    return base + Math.round(base * 0.5 * (remaining / ANSWER_SECONDS));
  }
  return artistOk ? Math.round(base * 0.3) : 0;
}
export const perfectBonus = (level) => 50 * level;
export const isExpired = (startedAt, now = Date.now()) => (now - new Date(startedAt).getTime()) / 1000 > LIMIT;
export const elapsedOf = (startedAt, now = Date.now()) => (now - new Date(startedAt).getTime()) / 1000;
export const reveal = (q) => ({ title: q.title, artist: q.artist, cover: q.cover, album: q.album, style: q.style || null, link: `https://www.deezer.com/track/${q.id}` });
export function validSlot(level, idx) {
  return Number.isInteger(level) && level >= 1 && level <= 3 && Number.isInteger(idx) && idx >= 0 && idx < PER_LEVEL;
}

// Série : jours consécutifs avec au moins un extrait joué (jusqu’à aujourd’hui ou hier).
export async function streakOf(userId, day = today()) {
  const rows = await sql`select distinct day from day_plays where user_id = ${userId} and day >= ${addDays(day, -400)} order by day desc`;
  const set = new Set(rows.map((x) => x.day));
  let d = set.has(day) ? day : addDays(day, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

// Melodies Studio : tables et aides communes (projets, sons importés, sons publiés, likes, défi de la semaine).
// Les comptes (table users), les amis (table follows) et l'accès accepté sont ceux de Melodies : même base de données.
import { sql, ensureSchema } from "./db";

let ready = globalThis.__studioReady;
export function ensureStudio() {
  if (!ready) {
    ready = (async () => {
      await ensureSchema();
      await sql`
        create table if not exists studio_projects (
          id text primary key,
          user_id int not null references users(id) on delete cascade,
          name text not null default 'Sans titre',
          data jsonb not null,
          updated_at timestamptz not null default now()
        )`;
      await sql`create index if not exists studio_projects_user_idx on studio_projects(user_id, updated_at desc)`;
      // Projets = dossiers pour classer plusieurs morceaux ensemble.
      await sql`
        create table if not exists studio_folders (
          id serial primary key,
          user_id int not null references users(id) on delete cascade,
          name text not null,
          created_at timestamptz not null default now()
        )`;
      await sql`alter table studio_projects add column if not exists folder_id int references studio_folders(id) on delete set null`;
      await sql`
        create table if not exists studio_samples (
          id serial primary key,
          user_id int not null references users(id) on delete cascade,
          name text not null,
          mime text not null,
          bytes bytea not null,
          size int not null,
          created_at timestamptz not null default now()
        )`;
      await sql`
        create table if not exists studio_tracks (
          id serial primary key,
          user_id int not null references users(id) on delete cascade,
          title text not null,
          data jsonb not null,
          week text,
          created_at timestamptz not null default now()
        )`;
      await sql`create index if not exists studio_tracks_week_idx on studio_tracks(week)`;
      await sql`
        create table if not exists studio_likes (
          user_id int not null references users(id) on delete cascade,
          track_id int not null references studio_tracks(id) on delete cascade,
          primary key (user_id, track_id)
        )`;
    })().catch((e) => {
      ready = null;
      globalThis.__studioReady = null;
      throw e;
    });
    globalThis.__studioReady = ready;
  }
  return ready;
}

// Un projet doit ressembler à un projet du studio, et rester d'une taille raisonnable.
export function validProject(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return false;
  if (!Array.isArray(p.channels) || !Array.isArray(p.patterns) || !p.song || !Array.isArray(p.song.clips)) return false;
  if (typeof p.bpm !== "number") return false;
  if (p.channels.length > 64 || p.patterns.length > 64) return false;
  return JSON.stringify(p).length <= 1_000_000;
}

// Semaine ISO (lundi → dimanche) et thème du défi.
const THEMES = [
  ["Lo-fi du dimanche", "Un beat calme entre 70 et 90 BPM, avec au moins un son de vinyle ou un accord lo-fi."],
  ["Tout en 808", "La basse doit venir d’un son 808 joué dans le piano roll."],
  ["Trois pistes, pas une de plus", "Un morceau complet avec seulement trois pistes dans le Channel rack."],
  ["House à 124", "Tempo à 124 BPM, kick sur chaque temps, et du sidechain sur une nappe."],
  ["Le swing", "Mets le swing au-dessus de 30 et fais groover le hi-hat."],
  ["Mineur harmonique", "Une mélodie dans la gamme mineur harmonique."],
  ["Un son à toi", "Importe un son que tu as enregistré toi-même et place-le au cœur du beat."],
  ["Trap en 140", "Tempo à 140 BPM, hi-hats rapides et un 808 qui glisse."],
  ["Seize mesures", "Un morceau de 16 mesures avec une intro, un couplet et un refrain."],
  ["Remix d’un ami", "Pars du son d’un ami avec « Remixer » et transforme-le."],
];
export function currentWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  const sunday = new Date(d);
  sunday.setUTCDate(d.getUTCDate() + (7 - day));
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const wk = Math.ceil(((d - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  const key = `${y}-S${String(wk).padStart(2, "0")}`;
  const [title, rules] = THEMES[(y * 53 + wk) % THEMES.length];
  const ends = sunday.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return { key, title, rules, ends };
}

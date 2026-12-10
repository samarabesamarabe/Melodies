// Connexion à la base Postgres (Neon en ligne, ou locale pour les tests).
import postgres from "postgres";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const local = !url || /localhost|127\.0\.0\.1/.test(url);

const globalForSql = globalThis;
export const sql =
  globalForSql.__melodiesSql ||
  postgres(url || "postgres://localhost/melodies", {
    ssl: local ? false : "require",
    max: 5,
    idle_timeout: 20,
    onnotice: () => {},
  });
globalForSql.__melodiesSql = sql;

// Crée les tables au premier appel (aucune commande SQL à lancer à la main).
let ready = globalForSql.__melodiesReady;
export function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      await sql`
        create table if not exists users (
          id serial primary key,
          pseudo text not null,
          pseudo_key text not null unique,
          pass_hash text not null,
          approved boolean not null default false,
          created_at timestamptz not null default now()
        )`;
      await sql`
        create table if not exists items (
          id serial primary key,
          kind text not null check (kind in ('album','titre')),
          deezer_id bigint not null,
          title text not null,
          artist text not null,
          year int,
          genre text,
          cover text,
          unique (kind, deezer_id)
        )`;
      await sql`
        create table if not exists logs (
          id serial primary key,
          user_id int not null references users(id) on delete cascade,
          item_id int not null references items(id) on delete cascade,
          listened_on date not null,
          rating real not null default 0,
          liked boolean not null default false,
          review text not null default '',
          created_at timestamptz not null default now()
        )`;
      await sql`create index if not exists logs_user_idx on logs(user_id, listened_on desc)`;
      await sql`
        create table if not exists watch (
          user_id int not null references users(id) on delete cascade,
          item_id int not null references items(id) on delete cascade,
          created_at timestamptz not null default now(),
          primary key (user_id, item_id)
        )`;
      await sql`
        create table if not exists follows (
          follower_id int not null references users(id) on delete cascade,
          followee_id int not null references users(id) on delete cascade,
          created_at timestamptz not null default now(),
          primary key (follower_id, followee_id)
        )`;
      // « vu » : la personne suivie a traité la notification (suivre en retour ou ignorer).
      await sql`alter table follows add column if not exists seen boolean not null default false`;
      // Profil : bio, photo (petite image stockée en base), Top 4.
      await sql`alter table users add column if not exists bio text not null default ''`;
      await sql`alter table users add column if not exists avatar text`;
      await sql`alter table users add column if not exists avatar_v int not null default 0`;
      await sql`alter table users add column if not exists top4 jsonb not null default '[]'::jsonb`;
    })().catch((e) => {
      ready = null;
      globalForSql.__melodiesReady = null;
      throw e;
    });
    globalForSql.__melodiesReady = ready;
  }
  return ready;
}

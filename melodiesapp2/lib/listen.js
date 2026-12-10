// Bouton « Écouter » : lien vers l'album, la chanson ou l'artiste dans le service de musique choisi.
// Deezer : lien exact (le catalogue de Melodies vient de Deezer).
// Spotify, Apple Music, YouTube Music : correspondance exacte via Odesli (song.link) pour les albums et
// les chansons ; sinon, et pour les artistes, une recherche dans l'application.
export const SERVICES = {
  deezer: "Deezer",
  spotify: "Spotify",
  apple: "Apple Music",
  youtube: "YouTube Music",
};
const ODESLI_KEY = { spotify: "spotify", apple: "appleMusic", youtube: "youtubeMusic" };

const cache = globalThis.__melodiesListen || (globalThis.__melodiesListen = new Map());

function searchUrl(service, q) {
  const e = encodeURIComponent(q);
  if (service === "spotify") return `https://open.spotify.com/search/${e}`;
  if (service === "apple") return `https://music.apple.com/fr/search?term=${e}`;
  if (service === "youtube") return `https://music.youtube.com/search?q=${e}`;
  return `https://www.deezer.com/search/${e}`;
}

export async function listenUrl(service, kind, id, title, artist) {
  const path = kind === "titre" ? "track" : kind === "artiste" ? "artist" : "album";
  const deezer = `https://www.deezer.com/${path}/${Number(id)}`;
  if (service === "deezer") return { url: deezer, exact: true };
  const q = kind === "artiste" ? title : `${title} ${artist}`.trim();
  if (kind === "artiste" || !ODESLI_KEY[service]) return { url: searchUrl(service, q), exact: false };
  const ck = `${service}:${path}:${id}`;
  if (cache.has(ck)) return cache.get(ck);
  let res = { url: searchUrl(service, q), exact: false };
  try {
    const key = process.env.ODESLI_API_KEY ? `&key=${encodeURIComponent(process.env.ODESLI_API_KEY)}` : "";
    const r = await fetch(`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(deezer)}&userCountry=FR${key}`, {
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 86400 },
    });
    if (r.ok) {
      const d = await r.json();
      const link = d?.linksByPlatform?.[ODESLI_KEY[service]]?.url;
      if (typeof link === "string" && link.startsWith("https://")) res = { url: link, exact: true };
    }
  } catch {}
  if (res.exact) {
    if (cache.size > 5000) cache.clear();
    cache.set(ck, res);
  }
  return res;
}

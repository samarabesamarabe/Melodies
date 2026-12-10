// Mise en forme d'un profil public (pseudo, bio, photo, Top 4).
export const profileOut = (u) => ({
  pseudo: u.pseudo,
  key: u.pseudo_key,
  bio: u.bio || "",
  av: u.avatar ? u.avatar_v || 1 : 0,
  top4: Array.isArray(u.top4) ? u.top4 : [],
});

// Ne garde que des albums propres, 4 au maximum (les cases vides restent null).
export function cleanTop4(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (let i = 0; i < 4; i++) {
    const a = list[i];
    if (!a) { out.push(null); continue; }
    const id = Number(a.deezerId);
    if (!Number.isFinite(id) || !a.title || !a.artist) { out.push(null); continue; }
    out.push({
      kind: a.kind === "titre" ? "titre" : "album",
      deezerId: id,
      title: String(a.title).slice(0, 300),
      artist: String(a.artist).slice(0, 300),
      year: a.year ? Number(a.year) || null : null,
      genre: a.genre ? String(a.genre).slice(0, 60) : null,
      cover: typeof a.cover === "string" && a.cover.startsWith("https://") ? a.cover : null,
    });
  }
  return out;
}

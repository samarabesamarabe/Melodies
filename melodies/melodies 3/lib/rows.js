// Mise en forme des lignes de la base pour le navigateur.
export const itemOut = (r) => ({
  kind: r.kind,
  deezerId: Number(r.deezer_id),
  title: r.title,
  artist: r.artist,
  year: r.year,
  genre: r.genre,
  cover: r.cover,
});

export const logOut = (r) => ({
  id: r.log_id,
  date: r.listened_on instanceof Date ? r.listened_on.toISOString().slice(0, 10) : String(r.listened_on).slice(0, 10),
  rating: Number(r.rating) || 0,
  liked: !!r.liked,
  review: r.review || "",
  item: itemOut(r),
});

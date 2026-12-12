# Melodies day

Le défi musical du jour entre amis : chaque jour, 3 niveaux (Tubes, Connus, Pépites) de 5 extraits de 5 secondes,
10 secondes pour taper le titre, des points selon la rapidité, et un classement entre amis (jour, semaine, depuis le début).
Mêmes extraits pour tout le monde, tirés du catalogue Deezer comme Melodies.

## Comptes partagés
Même base de données Neon que Melodies et Melodies Studio : même compte, mêmes amis, une seule demande d’accès.

## Variables d’environnement (Vercel)
- base de données : connecter la même base Neon (onglet Storage → Connect Project, sans branche ni nom de connexion)
- `SESSION_SECRET` : 32 caractères minimum
- `ADMIN_PSEUDO` : ton pseudo Melodies
- `CONTACT_EMAIL` : facultatif

`vercel.json` place le serveur à Paris (cdg1) pour que le catalogue et les classements Deezer soient ceux de la France.

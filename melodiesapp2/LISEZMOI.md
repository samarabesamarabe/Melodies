# Melodies : mettre le site en ligne

Melodies est un journal d'écoute musical entre amis : on cherche n'importe quel album ou chanson (catalogue Deezer, avec les vraies pochettes et un extrait de 30 secondes), on note, on critique, on tient sa watchlist et on suit ses amis.

Tout est gratuit : **GitHub** garde le code, **Vercel** fait tourner le site, **Neon** stocke les comptes et les journaux. Compte environ 20 minutes.

---

## Étape 1 : mettre le code sur GitHub

1. Crée un compte sur https://github.com (si tu n'en as pas).
2. En haut à droite, clique sur **+** puis **New repository**.
3. Nom : `melodies`. Laisse **Private** si tu veux que le code reste privé. Clique sur **Create repository**.
4. Sur la page suivante, clique sur le lien **uploading an existing file**.
5. Dézippe le dossier `melodiesapp` sur ton ordinateur, ouvre-le, sélectionne **tout son contenu** (les dossiers `app`, `lib`, `public` et les fichiers) et glisse-le dans la page.
6. Clique sur **Commit changes**.

## Étape 2 : créer le site sur Vercel

1. Va sur https://vercel.com et clique sur **Sign Up**, puis **Continue with GitHub**.
2. Clique sur **Add New… → Project**, puis sur **Import** à côté de `melodies`.
3. **Ne clique pas encore sur Deploy.** Ouvre la section **Environment Variables** et ajoute ces trois lignes (nom à gauche, valeur à droite) :

| Nom | Valeur |
|---|---|
| `SESSION_SECRET` | une longue suite de caractères au hasard, 40 ou plus (tape n'importe quoi de long, sans espaces). Ne la donne à personne. |
| `ADMIN_PSEUDO` | ton pseudo sur Melodies (par exemple celui que tu veux utiliser) |
| `CONTACT_EMAIL` | `melodies.rework@gmail.com` |

4. Clique sur **Deploy**. Le premier déploiement peut afficher le site sans base de données : c'est normal, on la branche juste après.

## Étape 3 : brancher la base de données (Neon)

1. Dans ton projet sur Vercel, ouvre l'onglet **Storage**.
2. Choisis **Neon** (Postgres sans serveur), puis **Create** / **Continue**, accepte l'offre gratuite, région **Europe (Frankfurt)** si on te la propose.
3. Relie la base au projet `melodies` (case cochée pour Production, Preview et Development). Vercel ajoute tout seul la variable `DATABASE_URL`.
4. Va dans l'onglet **Deployments**, clique sur les **…** du dernier déploiement, puis **Redeploy**.

Les tables se créent toutes seules au premier passage : tu n'as rien à taper.

## Étape 4 : créer ton compte (tout de suite)

1. Ouvre l'adresse de ton site (du type `melodies-xxxx.vercel.app`, visible sur la page du projet).
2. Clique sur **Créer un compte** et prends **exactement le pseudo** mis dans `ADMIN_PSEUDO`.
3. Ton compte est accepté d'office et tu vois la rubrique **Demandes d'accès** dans ton Profil.

> Fais-le avant de partager le lien : c'est le compte qui porte ce pseudo qui devient administrateur.

## Étape 5 : inviter tes amis

Envoie simplement l'adresse du site. Chacun :
1. crée un compte (pseudo + mot de passe),
2. clique sur **Envoyer la demande par mail** (le mail part vers `melodies.rework@gmail.com` avec son pseudo),
3. attend que tu cliques sur **Accepter** dans ton Profil : sa page s'ouvre alors.

Tu peux aussi **retirer l'accès** ou **supprimer** un compte depuis le Profil.

---

## Ce que fait le site

- **Catalogue Deezer** : vraies pochettes, liste des titres, extrait de 30 secondes ; pastilles Album / Chanson ; « ✓ ★★★★ » sur ce que tu as déjà noté.
- **Journal** : note, coup de cœur, critique ; modifier ou supprimer une écoute ou seulement sa critique. Une œuvre déjà notée s'ouvre directement en modification.
- **Watchlist**, **statistiques** et **profil** : photo, bio (160 caractères), **Top 4** de tes albums préférés.
- **Amis** : recherche parmi tous les membres, notification quand quelqu'un t'ajoute avec « Suivre en retour » ou « Ne pas suivre », page de profil de chaque ami (Top 4, journal, watchlist).
- **Accueil en rangées défilantes** (flèches ‹ ›) : recommandations des amis, « Parce que tu as aimé… » (d'après tes notes), dernières sorties, albums et chansons du moment, découvertes par style selon tes goûts, ce qu'écoutent tes amis, classiques incontournables, ta watchlist, tes écoutes récentes.
- **Recommander** : bouton sur chaque album, chanson et artiste ; la reco s'affiche sur ton profil et chez tes amis, et peut être envoyée en message.
- **Messages** : discussion avec tes amis, avec un album, une chanson ou un artiste en pièce jointe.
- **Fiche artiste** : albums et chansons populaires.
- **Web app iPhone** : dans Safari, Partager → « Sur l'écran d'accueil ».

## Bon à savoir

- **Personne ne peut modifier le site** à part toi : le code est sur ton GitHub, et chaque modification que tu y fais est remise en ligne par Vercel automatiquement.
- **Les mots de passe** ne sont jamais stockés en clair (ils sont chiffrés avec bcrypt).
- **Mot de passe oublié** : il n'y a pas encore de récupération automatique. Supprime le compte depuis ton Profil et la personne en recrée un.
- **Catalogue** : il vient de l'API publique de Deezer (gratuite, sans clé). Melodies doit rester un projet personnel et non commercial pour respecter ses conditions.
- **Changer l'adresse du site** : dans Vercel, onglet **Settings → Domains**, tu peux choisir un nom en `.vercel.app` libre, ou brancher un vrai nom de domaine si tu en achètes un.
- **Pour tester en local** (facultatif) : installe Node.js 20+, copie `.env.example` en `.env.local`, remplis-le, puis lance `npm install` et `npm run dev`.
